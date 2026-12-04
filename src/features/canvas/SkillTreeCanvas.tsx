"use client";

import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  Background,
  BackgroundVariant,
  type Connection,
  type EdgeTypes,
  MiniMap,
  type NodeMouseHandler,
  type NodeTypes,
  type OnEdgesChange,
  type OnNodesChange,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  useViewport,
} from "@xyflow/react";
import { AlertTriangle, Check, Plus, RotateCw, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CanvasDock } from "./CanvasDock";
import { PrerequisiteEdge, type PrerequisiteFlowEdge } from "./edges/PrerequisiteEdge";
import {
  NODE_ANCHOR_HALF,
  getEffectiveNodeDiameter,
  getNodeBoundaryDistance,
} from "./node-geometry";
import { type SkillFlowNode, SkillNodeCard } from "./nodes/SkillNodeCard";
import { TextBoxCard, type TextBoxFlowNode } from "./nodes/TextBoxCard";

type CanvasFlowNode = SkillFlowNode | TextBoxFlowNode;

const nodeTypes: NodeTypes = {
  skillNode: SkillNodeCard,
  textBoxNode: TextBoxCard,
};

const edgeTypes: EdgeTypes = {
  prerequisiteEdge: PrerequisiteEdge,
};

const FIT_VIEW_OPTIONS = { padding: 0.24, maxZoom: 1.05 } as const;
const SNAP_GRID: [number, number] = [28, 28];
const PAN_EDIT_BUTTONS = [1];
const PAN_VIEW_BUTTONS = [0, 1];
const MULTI_SELECT_KEYS = ["Shift", "Control", "Meta"];
const DELETE_KEYS = ["Delete"];
const PRO_OPTIONS = { hideAttribution: false } as const;

interface DraftConnectionLine {
  sourceNodeId: string;
  flowX: number;
  flowY: number;
  snappedTargetId: string | null;
}

/**
 * Isolated overlay so useViewport() only re-renders the SVG line during active "+" drag,
 * rather than re-rendering the entire SkillTreeCanvasInner on every pan/zoom frame.
 */
function DraftLineOverlay({
  draftLine,
  storeNodes,
  isDark,
}: {
  draftLine: DraftConnectionLine;
  storeNodes: readonly import("@/core/dag/types").TrailNode[];
  isDark: boolean;
}) {
  const viewport = useViewport();
  const srcNode = storeNodes.find((n) => n.id === draftLine.sourceNodeId);
  if (!srcNode) return null;

  const scx = srcNode.positionX + NODE_ANCHOR_HALF;
  const scy = srcNode.positionY + NODE_ANCHOR_HALF;
  const tgtNode = draftLine.snappedTargetId
    ? storeNodes.find((n) => n.id === draftLine.snappedTargetId)
    : null;

  const tcx = tgtNode ? tgtNode.positionX + NODE_ANCHOR_HALF : draftLine.flowX;
  const tcy = tgtNode ? tgtNode.positionY + NODE_ANCHOR_HALF : draftLine.flowY;
  const dx = tcx - scx;
  const dy = tcy - scy;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return null;

  const ux = dx / dist;
  const uy = dy / dist;
  const sr = getNodeBoundaryDistance(srcNode, ux, uy);
  const tr = tgtNode ? getNodeBoundaryDistance(tgtNode, ux, uy) : 0;

  const sx = (scx + ux * sr) * viewport.zoom + viewport.x;
  const sy = (scy + uy * sr) * viewport.zoom + viewport.y;
  const tx = (tcx - ux * tr) * viewport.zoom + viewport.x;
  const ty = (tcy - uy * tr) * viewport.zoom + viewport.y;
  const strokeColor = isDark ? "#EEEEEE" : "#393E46";

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
    >
      <line
        x1={sx}
        y1={sy}
        x2={tx}
        y2={ty}
        stroke={strokeColor}
        strokeWidth={tgtNode ? 2.4 : 1.8}
        strokeDasharray={tgtNode ? undefined : "5 5"}
        strokeLinecap="round"
      />
      {tgtNode && (
        <circle
          cx={tcx * viewport.zoom + viewport.x}
          cy={tcy * viewport.zoom + viewport.y}
          r={(getEffectiveNodeDiameter(tgtNode) / 2 + 6) * viewport.zoom}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.8}
          strokeOpacity={0.55}
        />
      )}
    </svg>
  );
}

function SkillTreeCanvasInner() {
  const { fitView, setCenter, getZoom, screenToFlowPosition } = useReactFlow();

  const activeBoard = useBoardStore((s) => s.activeBoard);
  const storeNodes = useBoardStore((s) => s.nodes);
  const storeEdges = useBoardStore((s) => s.edges);
  const storeTextBoxes = useBoardStore((s) => s.textBoxes);
  const evaluation = useBoardStore((s) => s.evaluation);
  const recentPulseEdgeIds = useBoardStore((s) => s.recentPulseEdgeIds);
  const recentUnlockedNodeIds = useBoardStore((s) => s.recentUnlockedNodeIds);
  const commitNodePositions = useBoardStore((s) => s.commitNodePositions);
  const connectNodes = useBoardStore((s) => s.connectNodes);
  const spawnChildNode = useBoardStore((s) => s.spawnChildNode);
  const deleteEdge = useBoardStore((s) => s.deleteEdge);
  const addTextBox = useBoardStore((s) => s.addTextBox);
  const deleteTextBox = useBoardStore((s) => s.deleteTextBox);
  const toggleNodeCompletion = useBoardStore((s) => s.toggleNodeCompletion);
  const incrementNumericMetric = useBoardStore((s) => s.incrementNumericMetric);

  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const isEditMode = useUiStore((s) => s.isEditMode);
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const theme = useUiStore((s) => s.theme);
  const doubleClickToProgress = useUiStore((s) => s.doubleClickToProgress);
  const autoCenterOnHover = useUiStore((s) => s.autoCenterOnHover);
  const selectNode = useUiStore((s) => s.selectNode);
  const setHoveredNode = useUiStore((s) => s.setHoveredNode);
  const setInspectorOpen = useUiStore((s) => s.setInspectorOpen);
  const focusCanvasRequest = useUiStore((s) => s.focusCanvasRequest);
  const rejectedCycleFeedback = useUiStore((s) => s.rejectedCycleFeedback);
  const plusDragSession = useUiStore((s) => s.plusDragSession);
  const clearPlusDrag = useUiStore((s) => s.clearPlusDrag);
  const setEditingTextBoxId = useUiStore((s) => s.setEditingTextBoxId);

  const [rfNodes, setRfNodes] = useState<CanvasFlowNode[]>([]);
  const [rfEdges, setRfEdges] = useState<PrerequisiteFlowEdge[]>([]);
  const [draftLine, setDraftLine] = useState<DraftConnectionLine | null>(null);
  const [isRotateKeyHeld, setIsRotateKeyHeld] = useState(false);

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const isCameraAnimatingRef = useRef(false);
  const hoverDwellTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cameraCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBoardIdRef = useRef<string | null>(null);
  const prevSelectedNodeIdRef = useRef<string | null>(selectedNodeId);
  const keepMultiSelectRef = useRef(false);
  const selectionDrivenByCanvasRef = useRef(false);
  const pendingSelectTextBoxIdRef = useRef<string | null>(null);
  const rotateDragCleanupRef = useRef<(() => void) | null>(null);
  const initialMapPositionsRef = useRef<{
    boardId: string;
    positions: Record<string, { x: number; y: number }>;
  } | null>(null);

  useEffect(() => {
    const boardId = activeBoard?.id;
    if (!boardId) return;
    if (initialMapPositionsRef.current?.boardId === boardId) return;
    if (storeNodes.length === 0 && storeTextBoxes.length === 0) return;

    const positions: Record<string, { x: number; y: number }> = {};
    for (const n of storeNodes) {
      positions[n.id] = { x: n.positionX, y: n.positionY };
    }
    for (const tb of storeTextBoxes) {
      positions[tb.id] = { x: tb.positionX, y: tb.positionY };
    }
    initialMapPositionsRef.current = { boardId, positions };
  }, [activeBoard?.id, storeNodes, storeTextBoxes]);

  useEffect(
    () => () => {
      if (hoverDwellTimerRef.current) clearTimeout(hoverDwellTimerRef.current);
      if (hoverLeaveTimerRef.current) clearTimeout(hoverLeaveTimerRef.current);
      if (cameraCooldownTimerRef.current) clearTimeout(cameraCooldownTimerRef.current);
      rotateDragCleanupRef.current?.();
    },
    [],
  );

  const layoutDirection = activeBoard?.layoutDirection ?? "TB";

  const centerOnNodeSmoothly = useCallback(
    (nodeId: string) => {
      const target = storeNodes.find((n) => n.id === nodeId);
      if (!target) return;

      isCameraAnimatingRef.current = true;
      if (cameraCooldownTimerRef.current) {
        clearTimeout(cameraCooldownTimerRef.current);
      }

      const currentZoom = getZoom();
      const targetZoom = Math.max(0.92, Math.min(1.18, currentZoom));

      void setCenter(target.positionX + NODE_ANCHOR_HALF, target.positionY + NODE_ANCHOR_HALF, {
        zoom: targetZoom,
        duration: 460,
      });

      cameraCooldownTimerRef.current = setTimeout(() => {
        isCameraAnimatingRef.current = false;
      }, 540);
    },
    [storeNodes, getZoom, setCenter],
  );

  // Precompute prerequisite parent IDs per node so SkillNodeCard can check hover targets locally
  const parentIdsByNodeId = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const e of storeEdges) {
      if (e.edgeKind !== "prerequisite") continue;
      const list = map.get(e.targetNodeId);
      if (list) list.push(e.sourceNodeId);
      else map.set(e.targetNodeId, [e.sourceNodeId]);
    }
    return map;
  }, [storeEdges]);

  const cycleSet = useMemo(
    () => new Set(rejectedCycleFeedback?.cycleNodeIds ?? []),
    [rejectedCycleFeedback],
  );
  const unlockedSet = useMemo(() => new Set(recentUnlockedNodeIds), [recentUnlockedNodeIds]);
  const pulseEdgeSet = useMemo(() => new Set(recentPulseEdgeIds), [recentPulseEdgeIds]);
  const illuminatedSet = useMemo(
    () => new Set(evaluation.illuminatedEdgeIds),
    [evaluation.illuminatedEdgeIds],
  );

  // Sync store nodes & text boxes -> React Flow nodes while preserving File-Explorer style multi-selection
  useEffect(() => {
    if (isDraggingRef.current) return;

    const storeSelectionChanged = prevSelectedNodeIdRef.current !== selectedNodeId;
    prevSelectedNodeIdRef.current = selectedNodeId;
    const keepExistingMulti = keepMultiSelectRef.current;
    keepMultiSelectRef.current = false;
    const drivenByCanvas = selectionDrivenByCanvasRef.current;
    selectionDrivenByCanvasRef.current = false;
    const newlyCreatedTbId = pendingSelectTextBoxIdRef.current;
    pendingSelectTextBoxIdRef.current = null;

    setRfNodes((prevNodes) => {
      const prevSelectedMap = new Map(prevNodes.map((pn) => [pn.id, Boolean(pn.selected)]));
      const isInitialSync = prevNodes.length === 0;

      const skillFlowNodes: CanvasFlowNode[] = storeNodes.map((node) => {
        const ev = evaluation.evaluations[node.id] ?? {
          nodeId: node.id,
          computedState: "available",
          isTopologicallyUnlocked: true,
          isPausedWithProgress: false,
          satisfiedPrereqCount: 0,
          totalPrereqCount: 0,
          requiredPrereqCount: 0,
          progressFraction: 0,
          progressLabel: null,
        };

        const isSelected =
          isInitialSync || (storeSelectionChanged && !drivenByCanvas)
            ? selectedNodeId === null
              ? false
              : keepExistingMulti
                ? Boolean(prevSelectedMap.get(node.id)) || node.id === selectedNodeId
                : node.id === selectedNodeId
            : Boolean(prevSelectedMap.get(node.id));

        return {
          id: node.id,
          type: "skillNode",
          position: { x: node.positionX, y: node.positionY },
          selected: isSelected,
          data: {
            trailNode: node,
            evaluation: ev,
            layoutDirection,
            parentIds: parentIdsByNodeId.get(node.id) ?? [],
            isRecentlyUnlocked: unlockedSet.has(node.id),
            isCycleHighlighted: cycleSet.has(node.id),
          },
        };
      });

      const textBoxFlowNodes: CanvasFlowNode[] = storeTextBoxes.map((tb) => ({
        id: tb.id,
        type: "textBoxNode",
        position: { x: tb.positionX, y: tb.positionY },
        selected: newlyCreatedTbId
          ? tb.id === newlyCreatedTbId
          : Boolean(prevSelectedMap.get(tb.id)),
        connectable: false,
        data: {
          textBox: tb,
        },
      }));

      return [...skillFlowNodes, ...textBoxFlowNodes];
    });
  }, [
    storeNodes,
    storeTextBoxes,
    evaluation,
    selectedNodeId,
    layoutDirection,
    parentIdsByNodeId,
    unlockedSet,
    cycleSet,
  ]);

  // Sync store edges -> React Flow edges
  useEffect(() => {
    const nodeMap = new Map(storeNodes.map((n) => [n.id, n]));

    setRfEdges((prevEdges) => {
      const prevSelectedIds = new Set(prevEdges.filter((e) => e.selected).map((e) => e.id));

      return storeEdges.map((edge) => {
        const targetNode = nodeMap.get(edge.targetNodeId);
        const sourceEval = evaluation.evaluations[edge.sourceNodeId];

        return {
          id: edge.id,
          source: edge.sourceNodeId,
          target: edge.targetNodeId,
          sourceHandle: "out",
          targetHandle: "in",
          type: "prerequisiteEdge",
          selected: prevSelectedIds.has(edge.id),
          data: {
            edgeKind: edge.edgeKind,
            sourceState: sourceEval?.computedState ?? "locked",
            targetUnlockMode: targetNode?.unlockMode ?? "ALL",
            isIlluminated: illuminatedSet.has(edge.id),
            isPulsing: pulseEdgeSet.has(edge.id),
          },
        };
      });
    });
  }, [storeEdges, storeNodes, evaluation, illuminatedSet, pulseEdgeSet]);

  // Fit view cleanly when switching boards
  useEffect(() => {
    if (!activeBoard || storeNodes.length === 0) return;
    if (lastBoardIdRef.current !== activeBoard.id) {
      lastBoardIdRef.current = activeBoard.id;
      const timer = setTimeout(() => {
        void fitView({ padding: 0.24, maxZoom: 1.05, duration: 300 });
      }, 45);
      return () => clearTimeout(timer);
    }
  }, [activeBoard, storeNodes.length, fitView]);

  // Respond to external focus requests (Sidebar click, Active Quests "Locate", Command Palette)
  useEffect(() => {
    if (!focusCanvasRequest) return;
    const timer = setTimeout(() => {
      centerOnNodeSmoothly(focusCanvasRequest.nodeId);
    }, 25);
    return () => clearTimeout(timer);
  }, [focusCanvasRequest, centerOnNodeSmoothly]);

  // Keyboard F shortcut to Fit View
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        targetEl?.isContentEditable
      ) {
        return;
      }
      const ui = useUiStore.getState();
      if (ui.isCommandOpen || ui.isNewGoalModalOpen || ui.isLauncherOpen || ui.confirmDialog) {
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        void fitView({ padding: 0.24, maxZoom: 1.1, duration: 300 });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fitView]);

  const onNodesChange: OnNodesChange<CanvasFlowNode> = useCallback(
    (changes) => {
      const textBoxIds = new Set(storeTextBoxes.map((tb) => tb.id));
      const selectChanges = changes.filter((ch) => ch.type === "select");
      const filteredChanges = changes.filter((ch) => {
        if (ch.type === "remove") {
          if (textBoxIds.has(ch.id)) {
            deleteTextBox(ch.id);
            return true;
          }
          return false;
        }
        return true;
      });
      if (filteredChanges.length > 0) {
        if (selectChanges.length > 0) {
          selectionDrivenByCanvasRef.current = true;
          const activeSelectedId = useUiStore.getState().selectedNodeId;
          if (
            activeSelectedId &&
            selectChanges.some(
              (sc) => sc.type === "select" && sc.id === activeSelectedId && !sc.selected,
            )
          ) {
            queueMicrotask(() => {
              useUiStore.getState().selectNode(null);
            });
          }
        }
        setRfNodes((nds) => applyNodeChanges(filteredChanges, nds));
      }
    },
    [storeTextBoxes, deleteTextBox],
  );

  const onEdgesChange: OnEdgesChange<PrerequisiteFlowEdge> = useCallback(
    (changes) => {
      for (const ch of changes) {
        if (ch.type === "remove") {
          deleteEdge(ch.id);
        }
      }
      setRfEdges((eds) => applyEdgeChanges(changes, eds));
    },
    [deleteEdge],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      connectNodes(connection.source, connection.target, "prerequisite");
    },
    [connectNodes],
  );

  const handleNodeMouseEnter: NodeMouseHandler<CanvasFlowNode> = useCallback(
    (_event, node) => {
      if (node.type !== "skillNode") return;
      if (useUiStore.getState().isEditMode) return;
      if (hoverLeaveTimerRef.current) {
        clearTimeout(hoverLeaveTimerRef.current);
        hoverLeaveTimerRef.current = null;
      }
      setHoveredNode(node.id);
      if (hoverDwellTimerRef.current) {
        clearTimeout(hoverDwellTimerRef.current);
      }

      if (autoCenterOnHover && !isDraggingRef.current && !isCameraAnimatingRef.current) {
        hoverDwellTimerRef.current = setTimeout(() => {
          if (!isDraggingRef.current && !isCameraAnimatingRef.current) {
            selectNode(node.id);
            centerOnNodeSmoothly(node.id);
          }
        }, 360);
      }
    },
    [autoCenterOnHover, selectNode, centerOnNodeSmoothly, setHoveredNode],
  );

  const handleNodeMouseLeave: NodeMouseHandler<CanvasFlowNode> = useCallback(
    (_event, node) => {
      if (node.type !== "skillNode") return;
      if (hoverDwellTimerRef.current) {
        clearTimeout(hoverDwellTimerRef.current);
        hoverDwellTimerRef.current = null;
      }
      if (hoverLeaveTimerRef.current) {
        clearTimeout(hoverLeaveTimerRef.current);
      }
      hoverLeaveTimerRef.current = setTimeout(() => {
        if (useUiStore.getState().hoveredNodeId === node.id) {
          setHoveredNode(null);
        }
      }, 150);
    },
    [setHoveredNode],
  );

  const handleFitView = useCallback(() => {
    void fitView({ padding: 0.24, maxZoom: 1.1, duration: 300 });
  }, [fitView]);

  const handleAddTextBox = useCallback(() => {
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    const pos = rect
      ? screenToFlowPosition({
          x: rect.left + rect.width / 2 - 110,
          y: rect.top + rect.height / 2 - 28,
        })
      : undefined;
    const id = addTextBox(pos);
    if (id) {
      pendingSelectTextBoxIdRef.current = id;
      selectNode(null);
      setEditingTextBoxId(id);
    }
  }, [screenToFlowPosition, addTextBox, selectNode, setEditingTextBoxId]);

  // Hold "R" + drag anywhere on the canvas to rotate all nodes around the map centroid
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        targetEl?.isContentEditable
      ) {
        return;
      }
      const ui = useUiStore.getState();
      if (ui.isCommandOpen || ui.isNewGoalModalOpen || ui.isLauncherOpen || ui.confirmDialog) {
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "r") {
        setIsRotateKeyHeld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "r") {
        setIsRotateKeyHeld(false);
      }
    };
    const onBlur = () => setIsRotateKeyHeld(false);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const handleRotatePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const totalItems = storeNodes.length + storeTextBoxes.length;
      if (!isRotateKeyHeld || e.button !== 0 || totalItems === 0) return;
      e.preventDefault();
      e.stopPropagation();

      // Compute centroid in flow coordinates across skill nodes and text boxes
      let sumX = 0;
      let sumY = 0;
      for (const n of storeNodes) {
        sumX += n.positionX;
        sumY += n.positionY;
      }
      for (const tb of storeTextBoxes) {
        sumX += tb.positionX;
        sumY += tb.positionY;
      }
      const cx = sumX / totalItems;
      const cy = sumY / totalItems;

      const rect = canvasContainerRef.current?.getBoundingClientRect();
      const pivotClientX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const pivotClientY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      const startAngle = Math.atan2(e.clientY - pivotClientY, e.clientX - pivotClientX);

      const snapshot = [
        ...storeNodes.map((n) => ({ id: n.id, x: n.positionX, y: n.positionY })),
        ...storeTextBoxes.map((tb) => ({ id: tb.id, x: tb.positionX, y: tb.positionY })),
      ];
      let latestPositions: Record<string, { x: number; y: number }> = {};

      isDraggingRef.current = true;

      const onMove = (ev: PointerEvent) => {
        const currAngle = Math.atan2(ev.clientY - pivotClientY, ev.clientX - pivotClientX);
        const theta = currAngle - startAngle;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);

        const nextPos: Record<string, { x: number; y: number }> = {};
        for (const item of snapshot) {
          const dx = item.x - cx;
          const dy = item.y - cy;
          nextPos[item.id] = {
            x: cx + dx * cos - dy * sin,
            y: cy + dx * sin + dy * cos,
          };
        }
        latestPositions = nextPos;
        setRfNodes((prev) =>
          prev.map((rn) => {
            const p = nextPos[rn.id];
            return p ? { ...rn, position: p } : rn;
          }),
        );
      };

      const cleanup = () => {
        isDraggingRef.current = false;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", cleanup);
        if (rotateDragCleanupRef.current === cleanup) {
          rotateDragCleanupRef.current = null;
        }
      };

      const onUp = () => {
        cleanup();
        if (Object.keys(latestPositions).length > 0) {
          commitNodePositions(latestPositions);
        }
      };

      rotateDragCleanupRef.current?.();
      rotateDragCleanupRef.current = cleanup;
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp, { once: true });
      window.addEventListener("pointercancel", cleanup, { once: true });
    },
    [isRotateKeyHeld, storeNodes, storeTextBoxes, commitNodePositions],
  );

  const handleRotateDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!isRotateKeyHeld || !activeBoard?.id) return;
      e.preventDefault();
      e.stopPropagation();

      const baseline = initialMapPositionsRef.current;
      if (baseline && baseline.boardId === activeBoard.id) {
        const resetUpdates: Record<string, { x: number; y: number }> = {};
        for (const n of storeNodes) {
          const orig = baseline.positions[n.id];
          if (orig) resetUpdates[n.id] = orig;
        }
        for (const tb of storeTextBoxes) {
          const orig = baseline.positions[tb.id];
          if (orig) resetUpdates[tb.id] = orig;
        }
        if (Object.keys(resetUpdates).length > 0) {
          commitNodePositions(resetUpdates);
        }
      }

      void fitView({ padding: 0.24, maxZoom: 1.1, duration: 300 });
    },
    [isRotateKeyHeld, activeBoard?.id, storeNodes, storeTextBoxes, commitNodePositions, fitView],
  );

  // Hold "+" to drag-connect to another node (with snap), or quick-click "+" to branch child
  useEffect(() => {
    if (!plusDragSession) {
      setDraftLine(null);
      return;
    }

    let isDraggingLine = false;
    let latestSnappedId: string | null = null;

    const findSnapTarget = (flowX: number, flowY: number): string | null => {
      let bestId: string | null = null;
      let bestDist = 56;
      for (const n of storeNodes) {
        if (n.id === plusDragSession.sourceNodeId) continue;
        const cx = n.positionX + NODE_ANCHOR_HALF;
        const cy = n.positionY + NODE_ANCHOR_HALF;
        const d = Math.hypot(flowX - cx, flowY - cy);
        if (d < bestDist) {
          bestDist = d;
          bestId = n.id;
        }
      }
      return bestId;
    };

    const onPointerMove = (e: PointerEvent) => {
      const distMoved = Math.hypot(
        e.clientX - plusDragSession.startClientX,
        e.clientY - plusDragSession.startClientY,
      );
      if (!isDraggingLine && distMoved > 6) {
        isDraggingLine = true;
      }
      if (!isDraggingLine) return;

      const flowPos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const snappedTargetId = findSnapTarget(flowPos.x, flowPos.y);
      latestSnappedId = snappedTargetId;
      setDraftLine({
        sourceNodeId: plusDragSession.sourceNodeId,
        flowX: flowPos.x,
        flowY: flowPos.y,
        snappedTargetId,
      });
    };

    const onPointerUp = () => {
      if (isDraggingLine) {
        if (latestSnappedId) {
          connectNodes(plusDragSession.sourceNodeId, latestSnappedId, "prerequisite");
        }
      } else {
        spawnChildNode(plusDragSession.sourceNodeId, plusDragSession.angleRad);
      }
      setDraftLine(null);
      clearPlusDrag();
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp, { once: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [
    plusDragSession,
    storeNodes,
    screenToFlowPosition,
    connectNodes,
    spawnChildNode,
    clearPlusDrag,
  ]);

  const selectedNode = useMemo(
    () => storeNodes.find((n) => n.id === selectedNodeId) ?? null,
    [storeNodes, selectedNodeId],
  );
  const selectedEval = selectedNode ? evaluation.evaluations[selectedNode.id] : undefined;

  const isDark = theme === "dark";

  return (
    <div
      ref={canvasContainerRef}
      onPointerDownCapture={handleRotatePointerDown}
      onDoubleClickCapture={handleRotateDoubleClick}
      className={`relative h-full w-full flex-1 overflow-hidden bg-canvas transition-colors duration-200 ${
        isRotateKeyHeld ? "cursor-crosshair" : ""
      }`}
    >
      {/* Rotate Mode Pill Indicator */}
      {isRotateKeyHeld && (
        <div className="animate-pill-enter pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-hairline bg-card/95 px-3.5 py-1.5 text-xs font-medium text-ink shadow-[0_8px_24px_rgba(57,62,70,0.12)] backdrop-blur-md">
          <RotateCw className="h-3.5 w-3.5 text-muted" />
          <span>Drag to rotate map · Double-click to reset</span>
        </div>
      )}
      {/* Cycle Detection Alert Banner */}
      {rejectedCycleFeedback && (
        <div className="animate-pill-enter pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-red-500/25 bg-card/95 px-3.5 py-2 text-[13px] font-medium text-red-700 shadow-[0_8px_24px_rgba(57,62,70,0.12)] backdrop-blur-md dark:border-red-400/30 dark:text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-500 dark:text-red-400" />
          <span>{rejectedCycleFeedback.message}</span>
        </div>
      )}

      {/* Floating Quick-Action Pill for Currently Viewed / Centered Node */}
      {selectedNode && selectedEval && (
        <div
          key={selectedNode.id}
          className="animate-pill-enter pointer-events-auto absolute right-4 top-4 z-20 flex items-center gap-2 rounded-xl border border-hairline bg-card/92 px-3.5 py-2 shadow-[0_8px_24px_rgba(57,62,70,0.10),0_1px_3px_rgba(57,62,70,0.06)] backdrop-blur-md dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
        >
          <div className="mr-1 max-w-[180px]">
            <div className="truncate text-[13px] font-semibold text-ink">{selectedNode.title}</div>
            <div className="font-mono-tabular text-[11px] text-muted">
              {selectedEval.progressLabel ?? selectedEval.computedState.replace("_", " ")}
            </div>
          </div>

          {selectedEval.computedState !== "locked" &&
            selectedNode.metricConfig.kind === "numeric" &&
            selectedEval.computedState !== "completed" &&
            selectedEval.computedState !== "mastered" && (
              <button
                type="button"
                onClick={() => incrementNumericMetric(selectedNode.id, 1)}
                className="btn-press font-mono-tabular inline-flex items-center gap-1 rounded-lg border border-strong bg-subtle px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-contrast hover:text-on-contrast"
              >
                <Plus className="h-3 w-3" />1
              </button>
            )}

          {selectedEval.computedState !== "locked" && (
            <button
              type="button"
              onClick={() => toggleNodeCompletion(selectedNode.id)}
              className={`btn-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                selectedEval.computedState === "completed" ||
                selectedEval.computedState === "mastered"
                  ? "border border-hairline bg-subtle text-ink hover:bg-hover"
                  : "bg-contrast text-on-contrast shadow-sm hover:bg-contrast-hover"
              }`}
            >
              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>
                {selectedEval.computedState === "completed" ||
                selectedEval.computedState === "mastered"
                  ? "Reopen"
                  : "Complete"}
              </span>
            </button>
          )}

          {isEditMode && (
            <button
              type="button"
              onClick={() => setInspectorOpen(!isInspectorOpen)}
              className={`btn-press inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                isInspectorOpen
                  ? "border-ink bg-contrast text-on-contrast"
                  : "border-hairline bg-canvas text-ink hover:bg-subtle"
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              <span>{isInspectorOpen ? "Hide details" : "Edit skill"}</span>
            </button>
          )}
        </div>
      )}

      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeMouseEnter={handleNodeMouseEnter}
        onNodeMouseLeave={handleNodeMouseLeave}
        onNodeClick={(e, node) => {
          const isModifier = e.shiftKey || e.ctrlKey || e.metaKey;
          if (node.type !== "skillNode") {
            if (!isModifier) {
              selectNode(null);
            }
            return;
          }
          setEditingTextBoxId(null);
          if (isModifier) {
            keepMultiSelectRef.current = true;
          }
          selectNode(node.id, { openInspector: isEditMode && !isModifier });
          if (!isModifier) {
            centerOnNodeSmoothly(node.id);
          }
        }}
        onNodeDoubleClick={(_e, node) => {
          if (node.type !== "skillNode") return;
          if (isEditMode) {
            selectNode(node.id, { openInspector: true });
            centerOnNodeSmoothly(node.id);
            return;
          }
          if (doubleClickToProgress) {
            const trailNode = storeNodes.find((n) => n.id === node.id);
            const ev = evaluation.evaluations[node.id];
            if (!trailNode || !ev || ev.computedState === "locked") return;
            if (
              trailNode.metricConfig.kind === "numeric" &&
              ev.computedState !== "completed" &&
              ev.computedState !== "mastered"
            ) {
              incrementNumericMetric(node.id, 1);
            } else {
              toggleNodeCompletion(node.id);
            }
          }
        }}
        onPaneClick={() => {
          selectNode(null);
          setHoveredNode(null);
          setEditingTextBoxId(null);
        }}
        onNodeDragStart={() => {
          isDraggingRef.current = true;
          if (hoverDwellTimerRef.current) {
            clearTimeout(hoverDwellTimerRef.current);
          }
        }}
        onNodeDragStop={(_e, _node, draggedNodes) => {
          isDraggingRef.current = false;
          const updates: Record<string, { x: number; y: number }> = {};
          for (const dn of draggedNodes) {
            updates[dn.id] = { x: dn.position.x, y: dn.position.y };
          }
          commitNodePositions(updates);
        }}
        nodesDraggable={isEditMode}
        nodesConnectable={isEditMode}
        selectionOnDrag={isEditMode}
        selectionMode={SelectionMode.Partial}
        panOnDrag={isEditMode ? PAN_EDIT_BUTTONS : PAN_VIEW_BUTTONS}
        zoomOnDoubleClick={false}
        snapToGrid={isEditMode && snapToGrid}
        snapGrid={SNAP_GRID}
        multiSelectionKeyCode={isEditMode ? MULTI_SELECT_KEYS : null}
        onlyRenderVisibleElements
        minZoom={0.22}
        maxZoom={1.9}
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        deleteKeyCode={isEditMode ? DELETE_KEYS : null}
        proOptions={PRO_OPTIONS}
      >
        {/* Live Hold-"+" Drag-to-Connect Preview Line */}
        {draftLine && (
          <DraftLineOverlay draftLine={draftLine} storeNodes={storeNodes} isDark={isDark} />
        )}
        <Background
          id="minor-grid"
          variant={BackgroundVariant.Lines}
          gap={28}
          lineWidth={1}
          color={isDark ? "rgba(146, 154, 171, 0.08)" : "rgba(146, 154, 171, 0.14)"}
        />
        <Background
          id="major-grid"
          variant={BackgroundVariant.Lines}
          gap={140}
          lineWidth={1}
          color={isDark ? "rgba(146, 154, 171, 0.16)" : "rgba(146, 154, 171, 0.24)"}
        />
        <MiniMap
          pannable
          zoomable
          className="hidden md:block"
          maskColor={isDark ? "rgba(34, 37, 42, 0.72)" : "rgba(238, 238, 238, 0.72)"}
          nodeColor={(node) => {
            if (node.type === "textBoxNode") {
              return isDark ? "rgba(146, 154, 171, 0.32)" : "rgba(146, 154, 171, 0.4)";
            }
            const st = (node as SkillFlowNode).data?.evaluation?.computedState;
            if (st === "mastered" || st === "completed") return isDark ? "#EEEEEE" : "#393E46";
            if (st === "in_progress") return "#D97706";
            if (st === "available") return isDark ? "#929AAB" : "#6C7483";
            return isDark ? "#464C57" : "#C4C9D4";
          }}
        />
      </ReactFlow>

      {/* Minimalist Bottom-Left Editing Controls Hint Panel */}
      {isEditMode && (
        <div className="pointer-events-none absolute bottom-5 left-4 z-20 hidden rounded-xl border border-ink/10 bg-card/86 px-3 py-2 text-[11px] shadow-md backdrop-blur-md dark:bg-panel/88 sm:block">
          <div className="space-y-1 text-body">
            <div className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink">Hold M1</span>
              <span>Select</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink">Drag selection</span>
              <span>Move</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink">Hold M3</span>
              <span>Pan view</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink">Hold R + Drag</span>
              <span>Rotate (2×Click reset)</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink">Hold +</span>
              <span>Connect</span>
            </div>
          </div>
        </div>
      )}

      <CanvasDock onFitView={handleFitView} onAddTextBox={handleAddTextBox} />
    </div>
  );
}

export function SkillTreeCanvas() {
  return (
    <ReactFlowProvider>
      <SkillTreeCanvasInner />
    </ReactFlowProvider>
  );
}
