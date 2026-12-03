"use client";

import { computeDownstreamLeverage } from "@/core/dag/graph-queries";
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
  type OnMove,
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
  type SkillFlowNode,
  SkillNodeCard,
  type UpcomingTrailPreview,
} from "./nodes/SkillNodeCard";

const nodeTypes: NodeTypes = {
  skillNode: SkillNodeCard,
};

const edgeTypes: EdgeTypes = {
  prerequisiteEdge: PrerequisiteEdge,
};

const NODE_ANCHOR_HALF = 28; // Half of 56x56 circular node anchor (aligns to 28px grid intersections)
const FIT_VIEW_OPTIONS = { padding: 0.24, maxZoom: 1.05 } as const;
const SNAP_GRID: [number, number] = [28, 28];
const PAN_EDIT_BUTTONS = [1];
const PAN_VIEW_BUTTONS = [0, 1];
const MULTI_SELECT_KEYS = ["Shift", "Control", "Meta"];
const DELETE_KEYS = ["Delete"];
const PRO_OPTIONS = { hideAttribution: false } as const;

function getCircleRadiusPx(type?: string): number {
  if (type === "root") return 31;
  if (type === "domain" || type === "milestone") return 27;
  return 23;
}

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
  const sr = getCircleRadiusPx(srcNode.type) + 2;
  const tr = tgtNode ? getCircleRadiusPx(tgtNode.type) + 2 : 0;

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
          r={(getCircleRadiusPx(tgtNode.type) + 6) * viewport.zoom}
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
  const evaluation = useBoardStore((s) => s.evaluation);
  const recentPulseEdgeIds = useBoardStore((s) => s.recentPulseEdgeIds);
  const recentUnlockedNodeIds = useBoardStore((s) => s.recentUnlockedNodeIds);
  const commitNodePositions = useBoardStore((s) => s.commitNodePositions);
  const connectNodes = useBoardStore((s) => s.connectNodes);
  const spawnChildNode = useBoardStore((s) => s.spawnChildNode);
  const deleteEdge = useBoardStore((s) => s.deleteEdge);
  const toggleNodeCompletion = useBoardStore((s) => s.toggleNodeCompletion);
  const incrementNumericMetric = useBoardStore((s) => s.incrementNumericMetric);

  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const hoveredNodeId = useUiStore((s) => s.hoveredNodeId);
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const isEditMode = useUiStore((s) => s.isEditMode);
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const theme = useUiStore((s) => s.theme);
  const doubleClickToProgress = useUiStore((s) => s.doubleClickToProgress);
  const autoCenterOnHover = useUiStore((s) => s.autoCenterOnHover);
  const selectNode = useUiStore((s) => s.selectNode);
  const setHoveredNode = useUiStore((s) => s.setHoveredNode);
  const setInspectorOpen = useUiStore((s) => s.setInspectorOpen);
  const setZoomFromViewportScale = useUiStore((s) => s.setZoomFromViewportScale);
  const focusCanvasRequest = useUiStore((s) => s.focusCanvasRequest);
  const rejectedCycleFeedback = useUiStore((s) => s.rejectedCycleFeedback);
  const plusDragSession = useUiStore((s) => s.plusDragSession);
  const clearPlusDrag = useUiStore((s) => s.clearPlusDrag);

  const [rfNodes, setRfNodes] = useState<SkillFlowNode[]>([]);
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

  const layoutDirection = activeBoard?.layoutDirection ?? "TB";
  const activeFocusNodeId = hoveredNodeId ?? selectedNodeId;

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

  // Precompute upcoming trails map & total downstream counts per node (independent of hover/selection)
  const { upcomingByNodeId, downstreamTotalByNodeId } = useMemo(() => {
    const nodeMap = new Map(storeNodes.map((n) => [n.id, n]));
    const upcomingMap = new Map<string, UpcomingTrailPreview[]>();

    for (const n of storeNodes) {
      upcomingMap.set(n.id, []);
    }

    for (const e of storeEdges) {
      if (e.edgeKind !== "prerequisite") continue;
      const child = nodeMap.get(e.targetNodeId);
      if (!child) continue;
      const childState = evaluation.evaluations[child.id]?.computedState ?? "locked";
      upcomingMap.get(e.sourceNodeId)?.push({
        id: child.id,
        title: child.title,
        state: childState,
      });
    }

    // Total downstream nodes (all states) via BFS
    const adj = new Map<string, string[]>();
    for (const e of storeEdges) {
      if (e.edgeKind !== "prerequisite") continue;
      const list = adj.get(e.sourceNodeId);
      if (list) list.push(e.targetNodeId);
      else adj.set(e.sourceNodeId, [e.targetNodeId]);
    }

    const totalMap = new Map<string, number>();
    for (const n of storeNodes) {
      const visited = new Set<string>([n.id]);
      const queue = [...(adj.get(n.id) ?? [])];
      let head = 0;
      while (head < queue.length) {
        const curr = queue[head++]!;
        if (visited.has(curr)) continue;
        visited.add(curr);
        for (const next of adj.get(curr) ?? []) {
          if (!visited.has(next)) queue.push(next);
        }
      }
      totalMap.set(n.id, visited.size - 1);
    }

    void computeDownstreamLeverage;

    return {
      upcomingByNodeId: upcomingMap,
      downstreamTotalByNodeId: totalMap,
    };
  }, [storeNodes, storeEdges, evaluation.evaluations]);

  const upcomingTargetSet = useMemo(
    () =>
      new Set<string>(
        activeFocusNodeId ? (upcomingByNodeId.get(activeFocusNodeId) ?? []).map((u) => u.id) : [],
      ),
    [upcomingByNodeId, activeFocusNodeId],
  );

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

  // Sync store nodes -> React Flow circular nodes
  useEffect(() => {
    if (isDraggingRef.current) return;

    const nextFlowNodes: SkillFlowNode[] = storeNodes.map((node) => {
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

      return {
        id: node.id,
        type: "skillNode",
        position: { x: node.positionX, y: node.positionY },
        selected: node.id === selectedNodeId,
        data: {
          trailNode: node,
          evaluation: ev,
          layoutDirection,
          upcomingTrails: upcomingByNodeId.get(node.id) ?? [],
          totalDownstreamCount: downstreamTotalByNodeId.get(node.id) ?? 0,
          isHovered: node.id === hoveredNodeId,
          isUpcomingTarget: upcomingTargetSet.has(node.id),
          isRecentlyUnlocked: unlockedSet.has(node.id),
          isCycleHighlighted: cycleSet.has(node.id),
        },
      };
    });

    setRfNodes(nextFlowNodes);
  }, [
    storeNodes,
    evaluation,
    selectedNodeId,
    hoveredNodeId,
    layoutDirection,
    upcomingByNodeId,
    downstreamTotalByNodeId,
    upcomingTargetSet,
    unlockedSet,
    cycleSet,
  ]);

  // Sync store edges -> React Flow edges (highlighting upcoming trails from hovered/selected node)
  useEffect(() => {
    const nodeMap = new Map(storeNodes.map((n) => [n.id, n]));

    setRfEdges((prevEdges) => {
      const prevSelectedIds = new Set(prevEdges.filter((e) => e.selected).map((e) => e.id));

      return storeEdges.map((edge) => {
        const targetNode = nodeMap.get(edge.targetNodeId);
        const sourceEval = evaluation.evaluations[edge.sourceNodeId];
        const isUpcomingHighlight =
          Boolean(activeFocusNodeId) &&
          edge.edgeKind === "prerequisite" &&
          edge.sourceNodeId === activeFocusNodeId;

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
            isUpcomingHighlight,
            isPulsing: pulseEdgeSet.has(edge.id),
          },
        };
      });
    });
  }, [storeEdges, storeNodes, evaluation, illuminatedSet, pulseEdgeSet, activeFocusNodeId]);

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
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        void fitView({ padding: 0.24, maxZoom: 1.1, duration: 300 });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fitView]);

  const onNodesChange: OnNodesChange<SkillFlowNode> = useCallback((changes) => {
    setRfNodes((nds) => applyNodeChanges(changes, nds));
  }, []);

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

  const onMove: OnMove = useCallback(
    (_event, viewport) => {
      setZoomFromViewportScale(viewport.zoom);
    },
    [setZoomFromViewportScale],
  );

  const handleNodeMouseEnter: NodeMouseHandler<SkillFlowNode> = useCallback(
    (_event, node) => {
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

  const handleNodeMouseLeave: NodeMouseHandler<SkillFlowNode> = useCallback(
    (_event, node) => {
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

  // Hold "R" + drag anywhere on the canvas to rotate all nodes around the map centroid
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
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
      if (!isRotateKeyHeld || e.button !== 0 || storeNodes.length === 0) return;
      e.preventDefault();
      e.stopPropagation();

      // Compute centroid in flow coordinates
      let sumX = 0;
      let sumY = 0;
      for (const n of storeNodes) {
        sumX += n.positionX;
        sumY += n.positionY;
      }
      const cx = sumX / storeNodes.length;
      const cy = sumY / storeNodes.length;

      const rect = canvasContainerRef.current?.getBoundingClientRect();
      const pivotClientX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const pivotClientY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      const startAngle = Math.atan2(e.clientY - pivotClientY, e.clientX - pivotClientX);

      const snapshot = storeNodes.map((n) => ({ id: n.id, x: n.positionX, y: n.positionY }));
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

      const onUp = () => {
        isDraggingRef.current = false;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        if (Object.keys(latestPositions).length > 0) {
          commitNodePositions(latestPositions);
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp, { once: true });
    },
    [isRotateKeyHeld, storeNodes, commitNodePositions],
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
  }, [plusDragSession, storeNodes, screenToFlowPosition, connectNodes, spawnChildNode, clearPlusDrag]);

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
      className={`relative h-full w-full flex-1 overflow-hidden bg-[#F7F7F7] transition-colors duration-200 dark:bg-[#22252A] ${
        isRotateKeyHeld ? "cursor-crosshair" : ""
      }`}
    >
      {/* Rotate Mode Pill Indicator */}
      {isRotateKeyHeld && (
        <div className="animate-pill-enter pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#393E46]/15 bg-white/95 px-3.5 py-1.5 text-[12px] font-medium text-[#393E46] shadow-[0_8px_24px_rgba(57,62,70,0.12)] backdrop-blur-md dark:border-[#F7F7F7]/15 dark:bg-[#2B2F36]/95 dark:text-[#F7F7F7]">
          <RotateCw className="h-3.5 w-3.5 text-[#929AAB]" />
          <span>Drag to rotate map</span>
        </div>
      )}
      {/* Cycle Detection Alert Banner */}
      {rejectedCycleFeedback && (
        <div className="animate-pill-enter pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-red-500/25 bg-white/95 px-3.5 py-2 text-[12.5px] font-medium text-red-700 shadow-[0_8px_24px_rgba(57,62,70,0.12)] backdrop-blur-md dark:border-red-400/30 dark:bg-[#2B2F36]/95 dark:text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-500 dark:text-red-400" />
          <span>{rejectedCycleFeedback.message}</span>
        </div>
      )}

      {/* Floating Quick-Action Pill for Currently Viewed / Centered Node */}
      {selectedNode && selectedEval && (
        <div
          key={selectedNode.id}
          className="animate-pill-enter pointer-events-auto absolute right-4 top-4 z-20 flex items-center gap-2 rounded-xl border border-[#393E46]/12 bg-white/92 px-3.5 py-2 shadow-[0_8px_24px_rgba(57,62,70,0.10),0_1px_3px_rgba(57,62,70,0.06)] backdrop-blur-md dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]/92 dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
        >
          <div className="mr-1 max-w-[180px]">
            <div className="truncate text-[12.5px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
              {selectedNode.title}
            </div>
            <div className="font-mono-tabular text-[10.5px] text-[#929AAB]">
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
                className="font-mono-tabular inline-flex items-center gap-1 rounded-lg border border-[#393E46]/18 bg-[#EEEEEE] px-2.5 py-1 text-[11.5px] font-medium text-[#393E46] hover:bg-[#393E46] hover:text-[#F7F7F7] dark:border-[#F7F7F7]/15 dark:bg-[#393E46] dark:text-[#F7F7F7] dark:hover:bg-[#EEEEEE] dark:hover:text-[#22252A]"
              >
                <Plus className="h-3 w-3" />1
              </button>
            )}

          {selectedEval.computedState !== "locked" && (
            <button
              type="button"
              onClick={() => toggleNodeCompletion(selectedNode.id)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                selectedEval.computedState === "completed" ||
                selectedEval.computedState === "mastered"
                  ? "border border-[#393E46]/15 bg-[#EEEEEE] text-[#393E46] hover:bg-[#E4E4E4] dark:border-[#F7F7F7]/15 dark:bg-[#393E46] dark:text-[#F7F7F7] dark:hover:bg-[#454B55]"
                  : "bg-[#393E46] text-[#F7F7F7] shadow-sm hover:bg-[#2B2F36] dark:bg-[#EEEEEE] dark:text-[#22252A] dark:hover:bg-white"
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
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                isInspectorOpen
                  ? "border-[#393E46] bg-[#393E46] text-[#F7F7F7] dark:border-[#EEEEEE] dark:bg-[#EEEEEE] dark:text-[#22252A]"
                  : "border-[#393E46]/15 bg-[#F7F7F7] text-[#393E46] hover:bg-[#EEEEEE] dark:border-[#F7F7F7]/15 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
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
        onMove={onMove}
        onNodeMouseEnter={handleNodeMouseEnter}
        onNodeMouseLeave={handleNodeMouseLeave}
        onNodeClick={(_e, node) => {
          selectNode(node.id, { openInspector: isEditMode });
          centerOnNodeSmoothly(node.id);
        }}
        onNodeDoubleClick={(_e, node) => {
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
            const st = (node as SkillFlowNode).data?.evaluation?.computedState;
            if (st === "mastered" || st === "completed") return isDark ? "#EEEEEE" : "#393E46";
            if (st === "in_progress") return "#D97706";
            if (st === "available") return isDark ? "#929AAB" : "#6C7483";
            return isDark ? "#464C57" : "#C4C9D4";
          }}
        />
      </ReactFlow>

      <CanvasDock onFitView={handleFitView} />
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
