import { canCreateEdge } from "@/core/dag/cycle-detection";
import type {
  EdgeKind,
  GraphEvaluationResult,
  LayoutDirection,
  ManualStatus,
  MetricConfig,
  NodeType,
  ProgressLog,
  TrailBoard,
  TrailEdge,
  TrailNode,
} from "@/core/dag/types";
import { evaluateGraph } from "@/core/dag/unlock-engine";
import {
  exportBoardToPortableJson,
  sanitizeAndInstantiatePortableBoard,
} from "@/core/portable/sanitizer";
import { createUlid } from "@/core/ulid";
import { STARTER_TEMPLATES } from "@/features/templates/starter-seeds";
import {
  type TreeStructureId,
  buildTreeStructureDocument,
} from "@/features/templates/tree-structures";
import {
  listStoredBoards,
  loadStoredBoardBundle,
  persistBoardMeta,
  persistEdges,
  persistFullBoardBundle,
  persistNodes,
  persistProgressLog,
  softDeleteStoredBoard,
} from "@/local-db/repository";
import { computeAutoLayoutPositions } from "@/workers/layout-graph";
import { create } from "zustand";
import { useUiStore } from "./ui-store";

interface GraphHistoryEntry {
  nodes: TrailNode[];
  edges: TrailEdge[];
}

const MAX_HISTORY = 40;
const EMPTY_EVALUATION: GraphEvaluationResult = {
  isValidDag: true,
  cycleNodeIds: [],
  topologicalOrder: [],
  evaluations: {},
  newlyUnlockedNodeIds: [],
  newlyUnlockedEdgeIds: [],
  illuminatedEdgeIds: [],
  completionPercentage: 0,
  completedCount: 0,
  totalActiveCount: 0,
};

interface BoardState {
  isHydrated: boolean;
  boards: TrailBoard[];
  archivedBoards: TrailBoard[];
  activeBoard: TrailBoard | null;
  nodes: TrailNode[];
  edges: TrailEdge[];
  logs: ProgressLog[];
  evaluation: GraphEvaluationResult;
  recentPulseEdgeIds: string[];
  recentUnlockedNodeIds: string[];
  undoStack: GraphHistoryEntry[];
  redoStack: GraphHistoryEntry[];

  hydrate: () => Promise<void>;
  switchBoard: (boardId: string) => Promise<void>;
  createBoardFromTemplate: (templateKey: string) => Promise<void>;
  createBoardFromStructure: (
    structureId: TreeStructureId,
    title: string,
    layoutDirection?: LayoutDirection,
    nodeCount?: number,
  ) => Promise<void>;
  createBlankBoard: (title?: string, layoutDirection?: LayoutDirection) => Promise<void>;
  importBoardFromJson: (rawInput: unknown) => Promise<{ prunedCycles: number }>;
  exportActiveBoardJson: (includeProgress?: boolean) => string | null;
  renameActiveBoard: (title: string) => Promise<void>;
  archiveBoard: (boardId: string) => Promise<void>;
  unarchiveBoard: (boardId: string) => Promise<void>;
  deleteBoard: (boardId: string) => Promise<void>;

  addStandaloneNode: (partial?: {
    type?: NodeType;
    title?: string;
    positionX?: number;
    positionY?: number;
  }) => string | null;
  addSkillWithOptions: (input: {
    title: string;
    summary?: string;
    type?: NodeType;
    parentNodeId?: string | null;
    metricConfig?: MetricConfig;
  }) => string | null;
  spawnChildNode: (parentNodeId: string, angleRad?: number) => string | null;
  commitNodePositions: (positions: Record<string, { x: number; y: number }>) => void;
  updateNodeFields: (
    nodeId: string,
    patch: Partial<
      Pick<
        TrailNode,
        | "title"
        | "summary"
        | "notesMd"
        | "iconName"
        | "iconImageUrl"
        | "imageUrl"
        | "showImageAsNode"
        | "imageSize"
        | "nodeSize"
        | "type"
        | "unlockMode"
        | "unlockThreshold"
        | "forceUnlocked"
      >
    >,
  ) => void;
  setNodeManualStatus: (nodeId: string, status: ManualStatus) => void;
  toggleNodeCompletion: (nodeId: string) => void;
  setNodeMetricKind: (nodeId: string, kind: MetricConfig["kind"]) => void;
  updateNumericMetricConfig: (nodeId: string, patch: { target?: number; unit?: string }) => void;
  incrementNumericMetric: (nodeId: string, delta: number) => void;
  addChecklistItem: (nodeId: string, label: string) => void;
  toggleChecklistItem: (nodeId: string, itemId: string) => void;
  removeChecklistItem: (nodeId: string, itemId: string) => void;
  addResourceLink: (nodeId: string, title: string, url: string) => void;
  removeResourceLink: (nodeId: string, resourceId: string) => void;

  connectNodes: (sourceNodeId: string, targetNodeId: string, edgeKind?: EdgeKind) => boolean;
  deleteEdge: (edgeId: string) => void;
  deleteNode: (nodeId: string) => void;

  runAutoLayout: (direction?: LayoutDirection) => Promise<void>;
  undo: () => void;
  redo: () => void;
}

function pushUndoEntry(stack: GraphHistoryEntry[], entry: GraphHistoryEntry): GraphHistoryEntry[] {
  const next = [...stack, entry];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export const useBoardStore = create<BoardState>((set, get) => {
  const triggerUnlockPulse = (edgeIds: string[], nodeIds: string[]) => {
    if (edgeIds.length === 0 && nodeIds.length === 0) return;
    set({
      recentPulseEdgeIds: edgeIds,
      recentUnlockedNodeIds: nodeIds,
    });
    setTimeout(() => {
      set({
        recentPulseEdgeIds: [],
        recentUnlockedNodeIds: [],
      });
    }, 1100);
  };

  const applyGraphMutation = (
    nextNodes: TrailNode[],
    nextEdges: TrailEdge[],
    options: { recordUndo?: boolean; animateUnlocks?: boolean } = {
      recordUndo: true,
      animateUnlocks: true,
    },
  ) => {
    const state = get();
    const prevEval = options.animateUnlocks ? state.evaluation.evaluations : undefined;
    const evaluation = evaluateGraph(nextNodes, nextEdges, prevEval);

    set({
      nodes: nextNodes,
      edges: nextEdges,
      evaluation,
      undoStack: options.recordUndo
        ? pushUndoEntry(state.undoStack, { nodes: state.nodes, edges: state.edges })
        : state.undoStack,
      redoStack: options.recordUndo ? [] : state.redoStack,
    });

    if (options.animateUnlocks) {
      triggerUnlockPulse(evaluation.newlyUnlockedEdgeIds, evaluation.newlyUnlockedNodeIds);
    }
  };

  return {
    isHydrated: false,
    boards: [],
    archivedBoards: [],
    activeBoard: null,
    nodes: [],
    edges: [],
    logs: [],
    evaluation: EMPTY_EVALUATION,
    recentPulseEdgeIds: [],
    recentUnlockedNodeIds: [],
    undoStack: [],
    redoStack: [],

    hydrate: async () => {
      if (get().isHydrated) return;

      // Default mobile viewports to Active Quests & collapsed sidebar on initial load
      if (typeof window !== "undefined" && window.innerWidth < 768) {
        useUiStore.getState().setActiveView("quests");
        useUiStore.getState().setSidebarOpen(false);
      }

      const allBoards = await listStoredBoards();
      const activeBoards = allBoards.filter((b) => !b.archivedAt);
      const archivedBoards = allBoards.filter((b) => Boolean(b.archivedAt));

      if (activeBoards.length > 0) {
        const firstBoard = activeBoards[0]!;
        const bundle = await loadStoredBoardBundle(firstBoard.id);
        const evaluation = evaluateGraph(bundle.nodes, bundle.edges);
        set({
          isHydrated: true,
          boards: activeBoards,
          archivedBoards,
          activeBoard: bundle.board ?? firstBoard,
          nodes: bundle.nodes,
          edges: bundle.edges,
          logs: bundle.logs,
          evaluation,
          undoStack: [],
          redoStack: [],
        });
        return;
      }

      // First visit: instantiate flagship Calisthenics starter trail immediately (0 blank-canvas friction)
      const defaultSeed = STARTER_TEMPLATES[0]!;
      const instantiated = sanitizeAndInstantiatePortableBoard(defaultSeed.buildDocument());
      await persistFullBoardBundle(instantiated.board, instantiated.nodes, instantiated.edges);
      const evaluation = evaluateGraph(instantiated.nodes, instantiated.edges);

      set({
        isHydrated: true,
        boards: [instantiated.board],
        archivedBoards,
        activeBoard: instantiated.board,
        nodes: instantiated.nodes,
        edges: instantiated.edges,
        logs: [],
        evaluation,
        undoStack: [],
        redoStack: [],
      });
    },

    switchBoard: async (boardId) => {
      const bundle = await loadStoredBoardBundle(boardId);
      if (!bundle.board) return;
      const evaluation = evaluateGraph(bundle.nodes, bundle.edges);
      useUiStore.getState().selectNode(null);
      set({
        activeBoard: bundle.board,
        nodes: bundle.nodes,
        edges: bundle.edges,
        logs: bundle.logs,
        evaluation,
        undoStack: [],
        redoStack: [],
      });
    },

    createBoardFromTemplate: async (templateKey) => {
      const tpl =
        STARTER_TEMPLATES.find((t) => t.key === templateKey) ??
        STARTER_TEMPLATES[STARTER_TEMPLATES.length - 1]!;
      const instantiated = sanitizeAndInstantiatePortableBoard(tpl.buildDocument());
      await persistFullBoardBundle(instantiated.board, instantiated.nodes, instantiated.edges);
      const evaluation = evaluateGraph(instantiated.nodes, instantiated.edges);
      useUiStore.getState().selectNode(null);
      useUiStore.getState().setLauncherOpen(false);

      set((s) => ({
        boards: [instantiated.board, ...s.boards],
        activeBoard: instantiated.board,
        nodes: instantiated.nodes,
        edges: instantiated.edges,
        logs: [],
        evaluation,
        undoStack: [],
        redoStack: [],
      }));
    },

    createBoardFromStructure: async (structureId, title, layoutDirection = "RADIAL", nodeCount) => {
      const doc = buildTreeStructureDocument(structureId, title, layoutDirection, nodeCount);
      const instantiated = sanitizeAndInstantiatePortableBoard(doc);
      const coords = await computeAutoLayoutPositions(
        instantiated.nodes,
        instantiated.edges,
        instantiated.board.layoutDirection,
      );
      const finalNodes = instantiated.nodes.map((n) => ({
        ...n,
        positionX: coords[n.id]?.x ?? n.positionX,
        positionY: coords[n.id]?.y ?? n.positionY,
      }));

      await persistFullBoardBundle(instantiated.board, finalNodes, instantiated.edges);
      const evaluation = evaluateGraph(finalNodes, instantiated.edges);
      const rootId = finalNodes[0]?.id ?? null;

      useUiStore.getState().setEditMode(true);
      useUiStore.getState().selectNode(rootId, { openInspector: false });
      useUiStore.getState().setNewGoalModalOpen(false);
      useUiStore.getState().setActiveView("canvas");

      set((s) => ({
        boards: [instantiated.board, ...s.boards],
        activeBoard: instantiated.board,
        nodes: finalNodes,
        edges: instantiated.edges,
        logs: [],
        evaluation,
        undoStack: [],
        redoStack: [],
      }));
    },

    createBlankBoard: async (title, layoutDirection = "RADIAL") => {
      const trimmedTitle = title?.trim() || "Untitled Goal";
      const now = new Date().toISOString();
      const boardId = createUlid();
      const rootNodeId = createUlid();

      const board: TrailBoard = {
        id: boardId,
        title: trimmedTitle,
        description: "Manually crafted skill trail",
        icon: "compass",
        layoutDirection,
        viewport: { x: 0, y: 0, zoom: 1 },
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      const rootNode: TrailNode = {
        id: rootNodeId,
        boardId,
        type: "root",
        title: trimmedTitle,
        summary: "Starting base node — branch or connect skills manually on the canvas.",
        notesMd: "",
        positionX: 360,
        positionY: 160,
        unlockMode: "ALL",
        unlockThreshold: 1,
        manualStatus: "idle",
        forceUnlocked: false,
        metricConfig: { kind: "boolean" },
        resources: [],
        xpWeight: 15,
        completedAt: null,
        updatedAt: now,
        deletedAt: null,
      };

      await persistFullBoardBundle(board, [rootNode], []);
      const evaluation = evaluateGraph([rootNode], []);
      useUiStore.getState().selectNode(rootNodeId, { openInspector: false });
      useUiStore.getState().setNewGoalModalOpen(false);
      useUiStore.getState().setActiveView("canvas");

      set((s) => ({
        boards: [board, ...s.boards],
        activeBoard: board,
        nodes: [rootNode],
        edges: [],
        logs: [],
        evaluation,
        undoStack: [],
        redoStack: [],
      }));
    },

    importBoardFromJson: async (rawInput) => {
      const instantiated = sanitizeAndInstantiatePortableBoard(rawInput);
      let finalNodes = instantiated.nodes;

      if (instantiated.needsAutoLayout) {
        const coords = await computeAutoLayoutPositions(
          instantiated.nodes,
          instantiated.edges,
          instantiated.board.layoutDirection,
        );
        finalNodes = instantiated.nodes.map((n) => ({
          ...n,
          positionX: coords[n.id]?.x ?? n.positionX,
          positionY: coords[n.id]?.y ?? n.positionY,
        }));
      }

      await persistFullBoardBundle(instantiated.board, finalNodes, instantiated.edges);
      const evaluation = evaluateGraph(finalNodes, instantiated.edges);
      useUiStore.getState().selectNode(null);
      useUiStore.getState().setLauncherOpen(false);

      set((s) => ({
        boards: [instantiated.board, ...s.boards],
        activeBoard: instantiated.board,
        nodes: finalNodes,
        edges: instantiated.edges,
        logs: [],
        evaluation,
        undoStack: [],
        redoStack: [],
      }));

      return { prunedCycles: instantiated.prunedCyclicEdgeCount };
    },

    exportActiveBoardJson: (includeProgress = true) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return null;
      const doc = exportBoardToPortableJson(activeBoard, nodes, edges, { includeProgress });
      return JSON.stringify(doc, null, 2);
    },

    renameActiveBoard: async (title) => {
      const { activeBoard, boards } = get();
      const trimmed = title.trim();
      if (!activeBoard || !trimmed) return;
      const updated: TrailBoard = {
        ...activeBoard,
        title: trimmed,
        updatedAt: new Date().toISOString(),
      };
      set({
        activeBoard: updated,
        boards: boards.map((b) => (b.id === updated.id ? updated : b)),
      });
      await persistBoardMeta(updated);
    },

    archiveBoard: async (boardId) => {
      const { boards, archivedBoards, activeBoard } = get();
      const target = boards.find((b) => b.id === boardId);
      if (!target || boards.length <= 1) return; // Always retain at least 1 active goal
      const now = new Date().toISOString();
      const archived: TrailBoard = { ...target, archivedAt: now, updatedAt: now };
      const remaining = boards.filter((b) => b.id !== boardId);
      set({
        boards: remaining,
        archivedBoards: [archived, ...archivedBoards],
      });
      await persistBoardMeta(archived);
      if (activeBoard?.id === boardId && remaining[0]) {
        await get().switchBoard(remaining[0].id);
      }
    },

    unarchiveBoard: async (boardId) => {
      const { boards, archivedBoards } = get();
      const target = archivedBoards.find((b) => b.id === boardId);
      if (!target) return;
      const now = new Date().toISOString();
      const restored: TrailBoard = { ...target, archivedAt: null, updatedAt: now };
      set({
        boards: [restored, ...boards],
        archivedBoards: archivedBoards.filter((b) => b.id !== boardId),
      });
      await persistBoardMeta(restored);
      await get().switchBoard(restored.id);
    },

    deleteBoard: async (boardId) => {
      const { boards, archivedBoards, activeBoard } = get();
      const isArchived = archivedBoards.some((b) => b.id === boardId);
      if (isArchived) {
        await softDeleteStoredBoard(boardId);
        set({ archivedBoards: archivedBoards.filter((b) => b.id !== boardId) });
        return;
      }
      if (boards.length <= 1) return; // Always retain at least 1 active trail
      await softDeleteStoredBoard(boardId);
      const remaining = boards.filter((b) => b.id !== boardId);
      set({ boards: remaining });
      if (activeBoard?.id === boardId && remaining[0]) {
        await get().switchBoard(remaining[0].id);
      }
    },

    addStandaloneNode: (partial) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return null;

      const now = new Date().toISOString();
      const maxY = nodes.reduce((acc, n) => Math.max(acc, n.positionY), 100);
      const newNode: TrailNode = {
        id: createUlid(),
        boardId: activeBoard.id,
        type: partial?.type ?? "skill",
        title: partial?.title ?? "New Milestone",
        summary: "",
        notesMd: "",
        positionX: partial?.positionX ?? 360,
        positionY: partial?.positionY ?? maxY + 150,
        unlockMode: "ALL",
        unlockThreshold: 1,
        manualStatus: "idle",
        forceUnlocked: false,
        metricConfig: { kind: "boolean" },
        resources: [],
        xpWeight: 15,
        completedAt: null,
        updatedAt: now,
        deletedAt: null,
      };

      const nextNodes = [...nodes, newNode];
      applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: false });
      useUiStore.getState().selectNode(newNode.id, { openInspector: true });
      void persistNodes(activeBoard.id, [newNode]);
      return newNode.id;
    },

    addSkillWithOptions: (input) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return null;

      const parent = input.parentNodeId
        ? (nodes.find((n) => n.id === input.parentNodeId && n.deletedAt === null) ?? null)
        : null;

      const isHorizontal = activeBoard.layoutDirection === "LR";
      const now = new Date().toISOString();

      let posX = 380;
      let posY = 120;

      if (parent) {
        const siblingCount = edges.filter(
          (e) => e.deletedAt === null && e.sourceNodeId === parent.id,
        ).length;
        const spread =
          siblingCount === 0
            ? 0
            : (siblingCount % 2 === 1 ? 1 : -1) * Math.ceil(siblingCount / 2) * 185;
        posX = isHorizontal ? parent.positionX + 210 : parent.positionX + spread;
        posY = isHorizontal ? parent.positionY + spread : parent.positionY + 175;
      } else if (nodes.length > 0) {
        const maxY = nodes.reduce((acc, n) => Math.max(acc, n.positionY), 80);
        posY = maxY + 160;
      }

      const newNode: TrailNode = {
        id: createUlid(),
        boardId: activeBoard.id,
        type: input.type ?? "skill",
        title: input.title,
        summary: input.summary ?? "",
        notesMd: "",
        positionX: posX,
        positionY: posY,
        unlockMode: "ALL",
        unlockThreshold: 1,
        manualStatus: "idle",
        forceUnlocked: false,
        metricConfig: input.metricConfig ?? { kind: "boolean" },
        resources: [],
        xpWeight: 15,
        completedAt: null,
        updatedAt: now,
        deletedAt: null,
      };

      const nextEdges = [...edges];
      let createdEdge: TrailEdge | null = null;
      if (parent) {
        createdEdge = {
          id: createUlid(),
          boardId: activeBoard.id,
          sourceNodeId: parent.id,
          targetNodeId: newNode.id,
          edgeKind: "prerequisite",
          label: null,
          updatedAt: now,
          deletedAt: null,
        };
        nextEdges.push(createdEdge);
      }

      applyGraphMutation([...nodes, newNode], nextEdges, {
        recordUndo: true,
        animateUnlocks: true,
      });
      useUiStore.getState().selectNode(newNode.id);
      void persistNodes(activeBoard.id, [newNode]);
      if (createdEdge) {
        void persistEdges(activeBoard.id, [createdEdge]);
      }
      return newNode.id;
    },

    spawnChildNode: (parentNodeId, angleRad) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return null;
      const parent = nodes.find((n) => n.id === parentNodeId && n.deletedAt === null);
      if (!parent) return null;

      const existingChildrenCount = edges.filter(
        (e) => e.deletedAt === null && e.sourceNodeId === parentNodeId,
      ).length;

      const isHorizontal = activeBoard.layoutDirection === "LR";
      const offsetSpread =
        existingChildrenCount === 0
          ? 0
          : (existingChildrenCount % 2 === 1 ? 1 : -1) *
            Math.ceil(existingChildrenCount / 2) *
            (isHorizontal ? 140 : 195);

      const posX =
        typeof angleRad === "number"
          ? Math.round(parent.positionX + Math.cos(angleRad) * 185)
          : isHorizontal
            ? parent.positionX + 330
            : parent.positionX + offsetSpread;
      const posY =
        typeof angleRad === "number"
          ? Math.round(parent.positionY + Math.sin(angleRad) * 185)
          : isHorizontal
            ? parent.positionY + offsetSpread
            : parent.positionY + 175;

      const now = new Date().toISOString();
      const childType: NodeType = parent.type === "root" ? "domain" : "skill";
      const childNode: TrailNode = {
        id: createUlid(),
        boardId: activeBoard.id,
        type: childType,
        title: childType === "domain" ? "New Domain" : "Next Skill Step",
        summary: "",
        notesMd: "",
        positionX: posX,
        positionY: posY,
        unlockMode: "ALL",
        unlockThreshold: 1,
        manualStatus: "idle",
        forceUnlocked: false,
        metricConfig: { kind: "boolean" },
        resources: [],
        xpWeight: 15,
        completedAt: null,
        updatedAt: now,
        deletedAt: null,
      };

      const newEdge: TrailEdge = {
        id: createUlid(),
        boardId: activeBoard.id,
        sourceNodeId: parent.id,
        targetNodeId: childNode.id,
        edgeKind: "prerequisite",
        label: null,
        updatedAt: now,
        deletedAt: null,
      };

      applyGraphMutation([...nodes, childNode], [...edges, newEdge], {
        recordUndo: true,
        animateUnlocks: true,
      });
      useUiStore.getState().selectNode(childNode.id);
      void persistNodes(activeBoard.id, [childNode]);
      void persistEdges(activeBoard.id, [newEdge]);
      return childNode.id;
    },

    commitNodePositions: (positions) => {
      const { activeBoard, boards, nodes, edges, undoStack } = get();
      if (!activeBoard) return;
      const now = new Date().toISOString();
      const changed: TrailNode[] = [];

      const nextNodes = nodes.map((n) => {
        const pos = positions[n.id];
        if (!pos) return n;
        if (
          Math.round(n.positionX) === Math.round(pos.x) &&
          Math.round(n.positionY) === Math.round(pos.y)
        ) {
          return n;
        }
        const updated = {
          ...n,
          positionX: Math.round(pos.x),
          positionY: Math.round(pos.y),
          updatedAt: now,
        };
        changed.push(updated);
        return updated;
      });

      if (changed.length === 0) return;

      const customPositions: Record<string, { x: number; y: number }> = {};
      for (const n of nextNodes) {
        if (n.deletedAt === null) {
          customPositions[n.id] = { x: n.positionX, y: n.positionY };
        }
      }

      const updatedBoard: TrailBoard = {
        ...activeBoard,
        layoutDirection: "CUSTOM",
        customPositions,
        updatedAt: now,
      };

      set({
        nodes: nextNodes,
        activeBoard: updatedBoard,
        boards: boards.map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
        undoStack: pushUndoEntry(undoStack, { nodes, edges }),
        redoStack: [],
      });
      void persistNodes(activeBoard.id, changed);
      void persistBoardMeta(updatedBoard);
    },

    updateNodeFields: (nodeId, patch) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return;
      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId) return n;
        updatedNode = { ...n, ...patch, updatedAt: now };
        return updatedNode;
      });

      if (!updatedNode) return;
      const affectsTopology =
        patch.unlockMode !== undefined ||
        patch.unlockThreshold !== undefined ||
        patch.forceUnlocked !== undefined;

      if (affectsTopology) {
        applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: true });
      } else {
        set({ nodes: nextNodes });
      }
      void persistNodes(activeBoard.id, [updatedNode]);
    },

    setNodeManualStatus: (nodeId, status) => {
      const { activeBoard, nodes, edges, logs } = get();
      if (!activeBoard) return;
      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId) return n;
        const completedAt =
          status === "completed" || status === "mastered" ? (n.completedAt ?? now) : null;
        updatedNode = {
          ...n,
          manualStatus: status,
          completedAt,
          updatedAt: now,
        };
        return updatedNode;
      });

      if (!updatedNode) return;
      applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: true });

      const log: ProgressLog = {
        id: createUlid(),
        boardId: activeBoard.id,
        nodeId,
        action: "status_change",
        deltaValue: null,
        note: `Marked ${status.replace("_", " ")}`,
        loggedAt: now,
      };
      set({ logs: [log, ...logs] });
      void persistNodes(activeBoard.id, [updatedNode]);
      void persistProgressLog(log);
    },

    toggleNodeCompletion: (nodeId) => {
      const { evaluation, nodes } = get();
      const node = nodes.find((n) => n.id === nodeId);
      const ev = evaluation.evaluations[nodeId];
      if (!node || !ev) return;

      if (ev.computedState === "locked") return;

      const isCurrentlyDone = node.manualStatus === "completed" || node.manualStatus === "mastered";
      get().setNodeManualStatus(nodeId, isCurrentlyDone ? "idle" : "completed");
    },

    setNodeMetricKind: (nodeId, kind) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return;
      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const nextMetric: MetricConfig =
        kind === "numeric"
          ? { kind: "numeric", current: 0, target: 10, unit: "reps" }
          : kind === "checklist"
            ? {
                kind: "checklist",
                items: [{ id: createUlid(), label: "First sub-milestone", completed: false }],
              }
            : { kind: "boolean" };

      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId) return n;
        updatedNode = { ...n, metricConfig: nextMetric, updatedAt: now };
        return updatedNode;
      });

      if (!updatedNode) return;
      applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: false });
      void persistNodes(activeBoard.id, [updatedNode]);
    },

    updateNumericMetricConfig: (nodeId, patch) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return;
      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId || n.metricConfig.kind !== "numeric") return n;
        const nextTarget =
          patch.target !== undefined
            ? Math.max(1, Math.round(patch.target))
            : n.metricConfig.target;
        const nextUnit = patch.unit !== undefined ? patch.unit : n.metricConfig.unit;
        updatedNode = {
          ...n,
          metricConfig: {
            kind: "numeric",
            current: Math.min(n.metricConfig.current, nextTarget),
            target: nextTarget,
            unit: nextUnit,
          },
          updatedAt: now,
        };
        return updatedNode;
      });

      if (!updatedNode) return;
      applyGraphMutation(nextNodes, edges, { recordUndo: false, animateUnlocks: false });
      void persistNodes(activeBoard.id, [updatedNode]);
    },

    incrementNumericMetric: (nodeId, delta) => {
      const { activeBoard, nodes, edges, logs, evaluation } = get();
      if (!activeBoard) return;
      if (evaluation.evaluations[nodeId]?.computedState === "locked") return;

      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId || n.metricConfig.kind !== "numeric") return n;
        const nextCurrent = Math.max(
          0,
          Math.min(n.metricConfig.target, n.metricConfig.current + delta),
        );
        let nextStatus: ManualStatus = n.manualStatus;
        if (nextCurrent >= n.metricConfig.target && n.manualStatus !== "mastered") {
          nextStatus = "completed";
        } else if (nextCurrent > 0 && nextCurrent < n.metricConfig.target) {
          nextStatus = "in_progress";
        } else if (nextCurrent === 0 && n.manualStatus !== "mastered") {
          nextStatus = "idle";
        }

        updatedNode = {
          ...n,
          manualStatus: nextStatus,
          completedAt:
            nextStatus === "completed" || nextStatus === "mastered" ? (n.completedAt ?? now) : null,
          metricConfig: {
            ...n.metricConfig,
            current: nextCurrent,
          },
          updatedAt: now,
        };
        return updatedNode;
      });

      if (!updatedNode) return;
      applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: true });

      const log: ProgressLog = {
        id: createUlid(),
        boardId: activeBoard.id,
        nodeId,
        action: "metric_delta",
        deltaValue: delta,
        note: null,
        loggedAt: now,
      };
      set({ logs: [log, ...logs] });
      void persistNodes(activeBoard.id, [updatedNode]);
      void persistProgressLog(log);
    },

    addChecklistItem: (nodeId, label) => {
      const { activeBoard, nodes, edges } = get();
      const trimmed = label.trim();
      if (!activeBoard || !trimmed) return;
      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId || n.metricConfig.kind !== "checklist") return n;
        updatedNode = {
          ...n,
          manualStatus: n.manualStatus === "completed" ? "in_progress" : n.manualStatus,
          metricConfig: {
            kind: "checklist",
            items: [
              ...n.metricConfig.items,
              { id: createUlid(), label: trimmed, completed: false },
            ],
          },
          updatedAt: now,
        };
        return updatedNode;
      });

      if (!updatedNode) return;
      applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: false });
      void persistNodes(activeBoard.id, [updatedNode]);
    },

    toggleChecklistItem: (nodeId, itemId) => {
      const { activeBoard, nodes, edges, evaluation } = get();
      if (!activeBoard) return;
      if (evaluation.evaluations[nodeId]?.computedState === "locked") return;

      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId || n.metricConfig.kind !== "checklist") return n;
        const items = n.metricConfig.items.map((it) =>
          it.id === itemId ? { ...it, completed: !it.completed } : it,
        );
        const doneCount = items.filter((it) => it.completed).length;
        let nextStatus: ManualStatus = n.manualStatus;
        if (items.length > 0 && doneCount === items.length && n.manualStatus !== "mastered") {
          nextStatus = "completed";
        } else if (doneCount > 0 && doneCount < items.length) {
          nextStatus = "in_progress";
        } else if (doneCount === 0 && n.manualStatus !== "mastered") {
          nextStatus = "idle";
        }

        updatedNode = {
          ...n,
          manualStatus: nextStatus,
          completedAt:
            nextStatus === "completed" || nextStatus === "mastered" ? (n.completedAt ?? now) : null,
          metricConfig: { kind: "checklist", items },
          updatedAt: now,
        };
        return updatedNode;
      });

      if (!updatedNode) return;
      applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: true });
      void persistNodes(activeBoard.id, [updatedNode]);
    },

    removeChecklistItem: (nodeId, itemId) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return;
      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId || n.metricConfig.kind !== "checklist") return n;
        updatedNode = {
          ...n,
          metricConfig: {
            kind: "checklist",
            items: n.metricConfig.items.filter((it) => it.id !== itemId),
          },
          updatedAt: now,
        };
        return updatedNode;
      });

      if (!updatedNode) return;
      applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: false });
      void persistNodes(activeBoard.id, [updatedNode]);
    },

    addResourceLink: (nodeId, title, url) => {
      const { activeBoard, nodes } = get();
      if (!activeBoard || !title.trim() || !url.trim()) return;
      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const normalizedUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId) return n;
        updatedNode = {
          ...n,
          resources: [
            ...n.resources,
            { id: createUlid(), title: title.trim(), url: normalizedUrl },
          ],
          updatedAt: now,
        };
        return updatedNode;
      });

      if (!updatedNode) return;
      set({ nodes: nextNodes });
      void persistNodes(activeBoard.id, [updatedNode]);
    },

    removeResourceLink: (nodeId, resourceId) => {
      const { activeBoard, nodes } = get();
      if (!activeBoard) return;
      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const nextNodes = nodes.map((n) => {
        if (n.id !== nodeId) return n;
        updatedNode = {
          ...n,
          resources: n.resources.filter((r) => r.id !== resourceId),
          updatedAt: now,
        };
        return updatedNode;
      });

      if (!updatedNode) return;
      set({ nodes: nextNodes });
      void persistNodes(activeBoard.id, [updatedNode]);
    },

    connectNodes: (sourceNodeId, targetNodeId, edgeKind = "prerequisite") => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return false;

      const check = canCreateEdge(nodes, edges, sourceNodeId, targetNodeId, edgeKind);
      if (!check.allowed) {
        if (check.reason === "cycle" || check.reason === "self_loop") {
          const titleMap = new Map(nodes.map((n) => [n.id, n.title]));
          const cycleTitles = (check.cyclePath ?? [sourceNodeId, targetNodeId])
            .map((id) => titleMap.get(id) ?? id)
            .join(" → ");
          useUiStore
            .getState()
            .flashCycleRejection(
              `Circular dependency blocked (${cycleTitles}). Skill trails must flow forward.`,
              check.cyclePath ?? [sourceNodeId, targetNodeId],
            );
        }
        return false;
      }

      const now = new Date().toISOString();
      const newEdge: TrailEdge = {
        id: createUlid(),
        boardId: activeBoard.id,
        sourceNodeId,
        targetNodeId,
        edgeKind,
        label: null,
        updatedAt: now,
        deletedAt: null,
      };

      applyGraphMutation(nodes, [...edges, newEdge], { recordUndo: true, animateUnlocks: true });
      void persistEdges(activeBoard.id, [newEdge]);
      return true;
    },

    deleteEdge: (edgeId) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return;
      const target = edges.find((e) => e.id === edgeId);
      if (!target) return;

      const now = new Date().toISOString();
      const tombstone: TrailEdge = { ...target, deletedAt: now, updatedAt: now };
      const nextEdges = edges.filter((e) => e.id !== edgeId);

      applyGraphMutation(nodes, nextEdges, { recordUndo: true, animateUnlocks: true });
      void persistEdges(activeBoard.id, [tombstone]);
    },

    deleteNode: (nodeId) => {
      const { activeBoard, nodes, edges } = get();
      if (!activeBoard) return;
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;

      const now = new Date().toISOString();
      const nodeTombstone: TrailNode = { ...target, deletedAt: now, updatedAt: now };
      const incidentEdges = edges.filter(
        (e) => e.sourceNodeId === nodeId || e.targetNodeId === nodeId,
      );
      const edgeTombstones = incidentEdges.map((e) => ({
        ...e,
        deletedAt: now,
        updatedAt: now,
      }));

      const nextNodes = nodes.filter((n) => n.id !== nodeId);
      const nextEdges = edges.filter((e) => e.sourceNodeId !== nodeId && e.targetNodeId !== nodeId);

      if (useUiStore.getState().selectedNodeId === nodeId) {
        useUiStore.getState().selectNode(null);
      }

      applyGraphMutation(nextNodes, nextEdges, { recordUndo: true, animateUnlocks: true });
      void persistNodes(activeBoard.id, [nodeTombstone]);
      if (edgeTombstones.length > 0) {
        void persistEdges(activeBoard.id, edgeTombstones);
      }
    },

    runAutoLayout: async (direction) => {
      const { activeBoard, boards, nodes, edges, undoStack } = get();
      if (!activeBoard || nodes.length === 0) return;

      const nextDirection = direction ?? activeBoard.layoutDirection;
      const now = new Date().toISOString();

      // Snapshot custom positions if currently in CUSTOM before switching to an auto-layout
      let savedCustomPositions = activeBoard.customPositions;
      if (activeBoard.layoutDirection === "CUSTOM" && nextDirection !== "CUSTOM") {
        savedCustomPositions = {};
        for (const n of nodes) {
          if (n.deletedAt === null) {
            savedCustomPositions[n.id] = { x: n.positionX, y: n.positionY };
          }
        }
      }

      const coords =
        nextDirection === "CUSTOM" && savedCustomPositions
          ? savedCustomPositions
          : await computeAutoLayoutPositions(nodes, edges, nextDirection);

      const nextNodes = nodes.map((n) => ({
        ...n,
        positionX: coords[n.id]?.x ?? n.positionX,
        positionY: coords[n.id]?.y ?? n.positionY,
        updatedAt: now,
      }));

      const updatedBoard: TrailBoard = {
        ...activeBoard,
        layoutDirection: nextDirection,
        customPositions: savedCustomPositions,
        updatedAt: now,
      };

      set({
        activeBoard: updatedBoard,
        boards: boards.map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
        nodes: nextNodes,
        undoStack: pushUndoEntry(undoStack, { nodes, edges }),
        redoStack: [],
      });

      await Promise.all([persistBoardMeta(updatedBoard), persistNodes(updatedBoard.id, nextNodes)]);
    },

    undo: () => {
      const { activeBoard, undoStack, redoStack, nodes, edges } = get();
      if (!activeBoard || undoStack.length === 0) return;
      const previous = undoStack[undoStack.length - 1]!;
      const evaluation = evaluateGraph(previous.nodes, previous.edges);

      set({
        nodes: previous.nodes,
        edges: previous.edges,
        evaluation,
        undoStack: undoStack.slice(0, -1),
        redoStack: pushUndoEntry(redoStack, { nodes, edges }),
      });

      void persistNodes(activeBoard.id, previous.nodes);
      void persistEdges(activeBoard.id, previous.edges);
    },

    redo: () => {
      const { activeBoard, undoStack, redoStack, nodes, edges } = get();
      if (!activeBoard || redoStack.length === 0) return;
      const next = redoStack[redoStack.length - 1]!;
      const evaluation = evaluateGraph(next.nodes, next.edges);

      set({
        nodes: next.nodes,
        edges: next.edges,
        evaluation,
        undoStack: pushUndoEntry(undoStack, { nodes, edges }),
        redoStack: redoStack.slice(0, -1),
      });

      void persistNodes(activeBoard.id, next.nodes);
      void persistEdges(activeBoard.id, next.edges);
    },
  };
});
