"use client";

import { computeDownstreamLeverage } from "@/core/dag/graph-queries";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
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
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
} from "@xyflow/react";
import { AlertTriangle, Check, Plus, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CanvasDock } from "./CanvasDock";
import { GreatSageBackground } from "./GreatSageBackground";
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

const NODE_ANCHOR_HALF = 42; // Half of 84x84 circular node anchor container

function SkillTreeCanvasInner() {
  const { fitView, setCenter, getZoom } = useReactFlow();

  const activeBoard = useBoardStore((s) => s.activeBoard);
  const storeNodes = useBoardStore((s) => s.nodes);
  const storeEdges = useBoardStore((s) => s.edges);
  const evaluation = useBoardStore((s) => s.evaluation);
  const recentPulseEdgeIds = useBoardStore((s) => s.recentPulseEdgeIds);
  const recentUnlockedNodeIds = useBoardStore((s) => s.recentUnlockedNodeIds);
  const commitNodePositions = useBoardStore((s) => s.commitNodePositions);
  const connectNodes = useBoardStore((s) => s.connectNodes);
  const deleteEdge = useBoardStore((s) => s.deleteEdge);
  const toggleNodeCompletion = useBoardStore((s) => s.toggleNodeCompletion);
  const incrementNumericMetric = useBoardStore((s) => s.incrementNumericMetric);

  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const hoveredNodeId = useUiStore((s) => s.hoveredNodeId);
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const autoCenterOnHover = useUiStore((s) => s.autoCenterOnHover);
  const selectNode = useUiStore((s) => s.selectNode);
  const setHoveredNode = useUiStore((s) => s.setHoveredNode);
  const setInspectorOpen = useUiStore((s) => s.setInspectorOpen);
  const setZoomFromViewportScale = useUiStore((s) => s.setZoomFromViewportScale);
  const focusCanvasRequest = useUiStore((s) => s.focusCanvasRequest);
  const rejectedCycleFeedback = useUiStore((s) => s.rejectedCycleFeedback);

  const [rfNodes, setRfNodes] = useState<SkillFlowNode[]>([]);
  const [rfEdges, setRfEdges] = useState<PrerequisiteFlowEdge[]>([]);
  const [viewportOffset, setViewportOffset] = useState({ x: 0, y: 0, zoom: 1 });

  const isDraggingRef = useRef(false);
  const isCameraAnimatingRef = useRef(false);
  const hoverDwellTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  // Precompute upcoming trails map & total downstream counts per node
  const { upcomingByNodeId, downstreamTotalByNodeId, upcomingTargetSet } = useMemo(() => {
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

    const activeTargets = new Set<string>(
      activeFocusNodeId ? (upcomingMap.get(activeFocusNodeId) ?? []).map((u) => u.id) : [],
    );

    // Ensure leverage helper stays exercised if needed
    void computeDownstreamLeverage;

    return {
      upcomingByNodeId: upcomingMap,
      downstreamTotalByNodeId: totalMap,
      upcomingTargetSet: activeTargets,
    };
  }, [storeNodes, storeEdges, evaluation.evaluations, activeFocusNodeId]);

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
      setViewportOffset(viewport);
    },
    [setZoomFromViewportScale],
  );

  const handleNodeMouseEnter: NodeMouseHandler<SkillFlowNode> = useCallback(
    (_event, node) => {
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

  const handleNodeMouseLeave: NodeMouseHandler<SkillFlowNode> = useCallback(() => {
    if (hoverDwellTimerRef.current) {
      clearTimeout(hoverDwellTimerRef.current);
      hoverDwellTimerRef.current = null;
    }
    setHoveredNode(null);
  }, [setHoveredNode]);

  const handleFitView = useCallback(() => {
    void fitView({ padding: 0.24, maxZoom: 1.1, duration: 300 });
  }, [fitView]);

  const selectedNode = useMemo(
    () => storeNodes.find((n) => n.id === selectedNodeId) ?? null,
    [storeNodes, selectedNodeId],
  );
  const selectedEval = selectedNode ? evaluation.evaluations[selectedNode.id] : undefined;

  return (
    <div className="relative h-full w-full flex-1 overflow-hidden bg-[#05070B]">
      {/* Tensura Great Sage Geometric Mind-Space Animated Background */}
      <GreatSageBackground
        viewportOffset={viewportOffset}
        isUnlockPulsing={recentPulseEdgeIds.length > 0}
        hasActiveSelection={Boolean(selectedNodeId || hoveredNodeId)}
      />

      {/* Cycle Detection Alert Banner */}
      {rejectedCycleFeedback && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-red-500/50 bg-[#221114]/95 px-3.5 py-2 text-[12.5px] text-red-200 shadow-lg backdrop-blur-md">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          <span>{rejectedCycleFeedback.message}</span>
        </div>
      )}

      {/* Floating Quick-Action Pill for Currently Viewed / Centered Node */}
      {selectedNode && selectedEval && (
        <div className="pointer-events-auto absolute right-4 top-4 z-20 flex items-center gap-2 rounded-xl border border-[#2C374F] bg-[#0B0F18]/92 px-3 py-2 shadow-2xl backdrop-blur-md">
          <div className="mr-1 max-w-[180px]">
            <div className="truncate text-[12.5px] font-semibold text-white">
              {selectedNode.title}
            </div>
            <div className="font-mono-tabular text-[10.5px] text-[#8E96A4]">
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
                className="font-mono-tabular inline-flex items-center gap-1 rounded-lg border border-[#3B82F6]/45 bg-[#3B82F6]/15 px-2.5 py-1 text-[11.5px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/25"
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
                  ? "border border-[#2A3346] bg-[#161C28] text-[#94A3B8] hover:text-white"
                  : "bg-[#10B981] text-[#05070B] hover:bg-[#34D399]"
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

          <button
            type="button"
            onClick={() => setInspectorOpen(!isInspectorOpen)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
              isInspectorOpen
                ? "border-[#60A5FA] bg-[#3B82F6]/20 text-white"
                : "border-[#2A3346] bg-[#141925] text-[#C8D0DF] hover:border-[#60A5FA]"
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>{isInspectorOpen ? "Hide details" : "Edit skill"}</span>
          </button>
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
          selectNode(node.id);
          centerOnNodeSmoothly(node.id);
        }}
        onNodeDoubleClick={(_e, node) => {
          selectNode(node.id, { openInspector: true });
          centerOnNodeSmoothly(node.id);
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
        onlyRenderVisibleElements
        minZoom={0.22}
        maxZoom={1.9}
        fitView
        fitViewOptions={{ padding: 0.24, maxZoom: 1.05 }}
        deleteKeyCode={["Delete"]}
        proOptions={{ hideAttribution: false }}
      >
        <MiniMap
          pannable
          zoomable
          className="hidden md:block"
          maskColor="rgba(5, 7, 11, 0.78)"
          nodeColor={(node) => {
            const st = (node as SkillFlowNode).data?.evaluation?.computedState;
            if (st === "mastered") return "#EAB308";
            if (st === "completed") return "#10B981";
            if (st === "in_progress") return "#F59E0B";
            if (st === "available") return "#60A5FA";
            return "#334155";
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
