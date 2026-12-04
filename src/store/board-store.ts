import { canCreateEdge } from "@/core/dag/cycle-detection";
import { buildCustomPositionsFromNodes, buildGraphPersistenceDelta } from "@/core/dag/history-diff";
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
  TrailTextBox,
} from "@/core/dag/types";
import { evaluateGraph } from "@/core/dag/unlock-engine";
import {
  exportBoardToPortableJson,
  sanitizeAndInstantiatePortableBoard,
} from "@/core/portable/sanitizer";
import { isSafeHttpUrl } from "@/core/portable/schema";
import { createUlid } from "@/core/ulid";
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

let switchBoardSeq = 0;
let unlockPulseTimer: ReturnType<typeof setTimeout> | null = null;

const pendingNodeWrites = new Map<
  string,
  { boardId: string; node: TrailNode; timer: ReturnType<typeof setTimeout> }
>();
let pendingBoardMetaWrite: {
  board: TrailBoard;
  timer: ReturnType<typeof setTimeout>;
} | null = null;

function runSafePersist(promise: Promise<unknown>, context: string) {
  void promise.catch((err) => {
    const detail = err instanceof Error ? err.message : "Local storage write failed";
    useUiStore.getState().setStorageError(`Could not save ${context}: ${detail}`);
  });
}

function clearPendingDebounceForBoard(boardId?: string) {
  for (const [key, entry] of pendingNodeWrites) {
    if (!boardId || entry.boardId === boardId) {
      clearTimeout(entry.timer);
      pendingNodeWrites.delete(key);
    }
  }
  if (pendingBoardMetaWrite && (!boardId || pendingBoardMetaWrite.board.id === boardId)) {
    clearTimeout(pendingBoardMetaWrite.timer);
    pendingBoardMetaWrite = null;
  }
}

export async function flushPendingPersistence(): Promise<void> {
  const byBoard = new Map<string, TrailNode[]>();
  for (const [key, entry] of pendingNodeWrites) {
    clearTimeout(entry.timer);
    const list = byBoard.get(entry.boardId);
    if (list) list.push(entry.node);
    else byBoard.set(entry.boardId, [entry.node]);
    pendingNodeWrites.delete(key);
  }

  const tasks: Promise<unknown>[] = [];
  for (const [boardId, nodesToFlush] of byBoard) {
    tasks.push(persistNodes(boardId, nodesToFlush));
  }
  if (pendingBoardMetaWrite) {
    clearTimeout(pendingBoardMetaWrite.timer);
    tasks.push(persistBoardMeta(pendingBoardMetaWrite.board));
    pendingBoardMetaWrite = null;
  }
  if (tasks.length > 0) {
    try {
      await Promise.all(tasks);
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Local storage write failed";
      useUiStore.getState().setStorageError(`Could not flush saved changes: ${detail}`);
    }
  }
}

function scheduleDebouncedNodePersist(boardId: string, node: TrailNode) {
  const prev = pendingNodeWrites.get(node.id);
  if (prev) clearTimeout(prev.timer);
  const timer = setTimeout(() => {
    pendingNodeWrites.delete(node.id);
    runSafePersist(persistNodes(boardId, [node]), "node details");
  }, 250);
  pendingNodeWrites.set(node.id, { boardId, node, timer });
}

function scheduleDebouncedBoardPersist(board: TrailBoard) {
  if (pendingBoardMetaWrite) clearTimeout(pendingBoardMetaWrite.timer);
  const timer = setTimeout(() => {
    pendingBoardMetaWrite = null;
    runSafePersist(persistBoardMeta(board), "map changes");
  }, 250);
  pendingBoardMetaWrite = { board, timer };
}

interface GraphHistoryEntry {
  nodes: TrailNode[];
  edges: TrailEdge[];
  textBoxes: TrailTextBox[];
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
  textBoxes: TrailTextBox[];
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
  spawnChildNode: (parentNodeId: string, angleRad?: number) => string | null;
  commitNodePositions: (positions: Record<string, { x: number; y: number }>) => void;
  updateNodeFields: (
    nodeId: string,
    patch: Partial<
      Pick<
        TrailNode,
        | "customLabel"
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

  addTextBox: (pos?: { x: number; y: number }) => string | null;
  updateTextBox: (
    textBoxId: string,
    patch: Partial<Pick<TrailTextBox, "text" | "width" | "height" | "fontSize">>,
    options?: { recordUndo?: boolean },
  ) => void;
  deleteTextBox: (textBoxId: string) => void;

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
    if (unlockPulseTimer) {
      clearTimeout(unlockPulseTimer);
    }
    set({
      recentPulseEdgeIds: edgeIds,
      recentUnlockedNodeIds: nodeIds,
    });
    unlockPulseTimer = setTimeout(() => {
      unlockPulseTimer = null;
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
        ? pushUndoEntry(state.undoStack, {
            nodes: state.nodes,
            edges: state.edges,
            textBoxes: state.textBoxes,
          })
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
    textBoxes: [],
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

      try {
        const allBoards = await listStoredBoards();
        const activeBoards = allBoards.filter((b) => !b.archivedAt);
        const archivedBoards = allBoards.filter((b) => Boolean(b.archivedAt));

        if (activeBoards.length > 0) {
          const firstBoard = activeBoards[0]!;
          const bundle = await loadStoredBoardBundle(firstBoard.id);
          const evaluation = evaluateGraph(bundle.nodes, bundle.edges);
          const resolvedBoard = bundle.board ?? firstBoard;
          set({
            isHydrated: true,
            boards: activeBoards,
            archivedBoards,
            activeBoard: resolvedBoard,
            nodes: bundle.nodes,
            edges: bundle.edges,
            textBoxes: resolvedBoard.textBoxes ?? [],
            logs: bundle.logs,
            evaluation,
            undoStack: [],
            redoStack: [],
          });
          return;
        }

        // First visit: instantiate flagship Calisthenics starter trail immediately (0 blank-canvas friction)
        const { STARTER_TEMPLATES } = await import("@/features/templates/starter-seeds");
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
          textBoxes: instantiated.board.textBoxes ?? [],
          logs: [],
          evaluation,
          undoStack: [],
          redoStack: [],
        });
      } catch (err) {
        const detail = err instanceof Error ? err.message : "Failed to access local IndexedDB";
        useUiStore
          .getState()
          .setStorageError(`Local storage unavailable (${detail}). Working in temporary memory.`);
        const { STARTER_TEMPLATES } = await import("@/features/templates/starter-seeds");
        const fallbackSeed = STARTER_TEMPLATES[0]!;
        const instantiated = sanitizeAndInstantiatePortableBoard(fallbackSeed.buildDocument());
        const evaluation = evaluateGraph(instantiated.nodes, instantiated.edges);
        set({
          isHydrated: true,
          boards: [instantiated.board],
          archivedBoards: [],
          activeBoard: instantiated.board,
          nodes: instantiated.nodes,
          edges: instantiated.edges,
          textBoxes: instantiated.board.textBoxes ?? [],
          logs: [],
          evaluation,
          undoStack: [],
          redoStack: [],
        });
      }
    },

    switchBoard: async (boardId) => {
      await flushPendingPersistence();
      const seq = ++switchBoardSeq;
      try {
        const bundle = await loadStoredBoardBundle(boardId);
        if (seq !== switchBoardSeq || !bundle.board) return;
        const evaluation = evaluateGraph(bundle.nodes, bundle.edges);
        useUiStore.getState().selectNode(null);
        set({
          activeBoard: bundle.board,
          nodes: bundle.nodes,
          edges: bundle.edges,
          textBoxes: bundle.board.textBoxes ?? [],
          logs: bundle.logs,
          evaluation,
          undoStack: [],
          redoStack: [],
        });
      } catch (err) {
        const detail = err instanceof Error ? err.message : "Failed to load map";
        useUiStore.getState().setStorageError(`Could not switch map: ${detail}`);
      }
    },

    createBoardFromTemplate: async (templateKey) => {
      await flushPendingPersistence();
      switchBoardSeq++;
      const { STARTER_TEMPLATES } = await import("@/features/templates/starter-seeds");
      const tpl =
        STARTER_TEMPLATES.find((t) => t.key === templateKey) ??
        STARTER_TEMPLATES[STARTER_TEMPLATES.length - 1]!;
      const instantiated = sanitizeAndInstantiatePortableBoard(tpl.buildDocument());
      runSafePersist(
        persistFullBoardBundle(instantiated.board, instantiated.nodes, instantiated.edges),
        "new map",
      );
      const evaluation = evaluateGraph(instantiated.nodes, instantiated.edges);
      useUiStore.getState().selectNode(null);
      useUiStore.getState().setLauncherOpen(false);

      set((s) => ({
        boards: [instantiated.board, ...s.boards],
        activeBoard: instantiated.board,
        nodes: instantiated.nodes,
        edges: instantiated.edges,
        textBoxes: instantiated.board.textBoxes ?? [],
        logs: [],
        evaluation,
        undoStack: [],
        redoStack: [],
      }));
    },

    createBoardFromStructure: async (structureId, title, layoutDirection, nodeCount) => {
      switchBoardSeq++;
      const resolvedDirection = layoutDirection ?? "RADIAL";
      const doc = buildTreeStructureDocument(structureId, title, resolvedDirection, nodeCount);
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

      runSafePersist(
        persistFullBoardBundle(instantiated.board, finalNodes, instantiated.edges),
        "new map",
      );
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
        textBoxes: instantiated.board.textBoxes ?? [],
        logs: [],
        evaluation,
        undoStack: [],
        redoStack: [],
      }));
    },

    importBoardFromJson: async (rawInput) => {
      await flushPendingPersistence();
      switchBoardSeq++;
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
        textBoxes: instantiated.board.textBoxes ?? [],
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
      runSafePersist(persistNodes(activeBoard.id, [newNode]), "new node");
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
      runSafePersist(persistNodes(activeBoard.id, [childNode]), "child node");
      runSafePersist(persistEdges(activeBoard.id, [newEdge]), "child edge");
      return childNode.id;
    },

    commitNodePositions: (positions) => {
      const { activeBoard, boards, nodes, edges, textBoxes, undoStack } = get();
      if (!activeBoard) return;
      const now = new Date().toISOString();
      const changed: TrailNode[] = [];
      let textBoxesChanged = false;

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

      const nextTextBoxes = textBoxes.map((tb) => {
        const pos = positions[tb.id];
        if (!pos) return tb;
        if (
          Math.round(tb.positionX) === Math.round(pos.x) &&
          Math.round(tb.positionY) === Math.round(pos.y)
        ) {
          return tb;
        }
        textBoxesChanged = true;
        return {
          ...tb,
          positionX: Math.round(pos.x),
          positionY: Math.round(pos.y),
          updatedAt: now,
        };
      });

      if (changed.length === 0 && !textBoxesChanged) return;

      const customPositions: Record<string, { x: number; y: number }> = {};
      for (const n of nextNodes) {
        if (n.deletedAt === null) {
          customPositions[n.id] = { x: n.positionX, y: n.positionY };
        }
      }

      const updatedBoard: TrailBoard = {
        ...activeBoard,
        layoutDirection: changed.length > 0 ? "CUSTOM" : activeBoard.layoutDirection,
        customPositions,
        textBoxes: nextTextBoxes,
        updatedAt: now,
      };

      set({
        nodes: nextNodes,
        textBoxes: nextTextBoxes,
        activeBoard: updatedBoard,
        boards: boards.map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
        undoStack: pushUndoEntry(undoStack, { nodes, edges, textBoxes }),
        redoStack: [],
      });
      if (changed.length > 0) {
        runSafePersist(persistNodes(activeBoard.id, changed), "node positions");
      }
      runSafePersist(persistBoardMeta(updatedBoard), "map layout");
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
      const affectsUndo = affectsTopology || patch.imageSize !== undefined;

      if (affectsTopology) {
        applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: true });
      } else if (affectsUndo) {
        applyGraphMutation(nextNodes, edges, { recordUndo: true, animateUnlocks: false });
      } else {
        set({ nodes: nextNodes });
      }
      scheduleDebouncedNodePersist(activeBoard.id, updatedNode);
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
      runSafePersist(persistNodes(activeBoard.id, [updatedNode]), "node status");
      runSafePersist(persistProgressLog(log), "progress log");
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
      runSafePersist(persistNodes(activeBoard.id, [updatedNode]), "metric type");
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
      scheduleDebouncedNodePersist(activeBoard.id, updatedNode);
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
      runSafePersist(persistNodes(activeBoard.id, [updatedNode]), "metric progress");
      runSafePersist(persistProgressLog(log), "progress log");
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
      runSafePersist(persistNodes(activeBoard.id, [updatedNode]), "checklist item");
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
      runSafePersist(persistNodes(activeBoard.id, [updatedNode]), "checklist toggle");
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
      runSafePersist(persistNodes(activeBoard.id, [updatedNode]), "checklist removal");
    },

    addResourceLink: (nodeId, title, url) => {
      const { activeBoard, nodes } = get();
      if (!activeBoard || !title.trim() || !url.trim()) return;
      const now = new Date().toISOString();
      let updatedNode: TrailNode | null = null;

      const normalizedUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
      if (!isSafeHttpUrl(normalizedUrl)) return;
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
      runSafePersist(persistNodes(activeBoard.id, [updatedNode]), "resource link");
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
      runSafePersist(persistNodes(activeBoard.id, [updatedNode]), "resource removal");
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
      runSafePersist(persistEdges(activeBoard.id, [newEdge]), "connection");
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
      runSafePersist(persistEdges(activeBoard.id, [tombstone]), "edge deletion");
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
      runSafePersist(persistNodes(activeBoard.id, [nodeTombstone]), "node deletion");
      if (edgeTombstones.length > 0) {
        runSafePersist(persistEdges(activeBoard.id, edgeTombstones), "edge cleanup");
      }
    },

    addTextBox: (pos) => {
      const { activeBoard, boards, nodes, edges, textBoxes, undoStack } = get();
      if (!activeBoard) return null;
      const now = new Date().toISOString();
      const maxY = nodes.reduce((acc, n) => Math.max(acc, n.positionY), 100);
      const newTextBox: TrailTextBox = {
        id: createUlid(),
        text: "Text",
        positionX: Math.round(pos?.x ?? 340),
        positionY: Math.round(pos?.y ?? maxY + 120),
        width: 220,
        fontSize: "md",
        updatedAt: now,
      };
      const nextTextBoxes = [...textBoxes, newTextBox];
      const updatedBoard: TrailBoard = {
        ...activeBoard,
        textBoxes: nextTextBoxes,
        updatedAt: now,
      };
      set({
        textBoxes: nextTextBoxes,
        activeBoard: updatedBoard,
        boards: boards.map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
        undoStack: pushUndoEntry(undoStack, { nodes, edges, textBoxes }),
        redoStack: [],
      });
      runSafePersist(persistBoardMeta(updatedBoard), "text box");
      return newTextBox.id;
    },

    updateTextBox: (textBoxId, patch, options = { recordUndo: true }) => {
      const { activeBoard, boards, nodes, edges, textBoxes, undoStack } = get();
      if (!activeBoard) return;
      const now = new Date().toISOString();
      let changed = false;
      const nextTextBoxes = textBoxes.map((tb) => {
        if (tb.id !== textBoxId) return tb;
        changed = true;
        return { ...tb, ...patch, updatedAt: now };
      });
      if (!changed) return;
      const updatedBoard: TrailBoard = {
        ...activeBoard,
        textBoxes: nextTextBoxes,
        updatedAt: now,
      };
      set({
        textBoxes: nextTextBoxes,
        activeBoard: updatedBoard,
        boards: boards.map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
        undoStack:
          options.recordUndo !== false
            ? pushUndoEntry(undoStack, { nodes, edges, textBoxes })
            : undoStack,
        redoStack: options.recordUndo !== false ? [] : get().redoStack,
      });
      scheduleDebouncedBoardPersist(updatedBoard);
    },

    deleteTextBox: (textBoxId) => {
      const { activeBoard, boards, nodes, edges, textBoxes, undoStack } = get();
      if (!activeBoard) return;
      const nextTextBoxes = textBoxes.filter((tb) => tb.id !== textBoxId);
      if (nextTextBoxes.length === textBoxes.length) return;
      const now = new Date().toISOString();
      const updatedBoard: TrailBoard = {
        ...activeBoard,
        textBoxes: nextTextBoxes,
        updatedAt: now,
      };
      set({
        textBoxes: nextTextBoxes,
        activeBoard: updatedBoard,
        boards: boards.map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
        undoStack: pushUndoEntry(undoStack, { nodes, edges, textBoxes }),
        redoStack: [],
      });
      runSafePersist(persistBoardMeta(updatedBoard), "text box deletion");
    },

    undo: () => {
      const { activeBoard, boards, undoStack, redoStack, nodes, edges, textBoxes } = get();
      if (!activeBoard || undoStack.length === 0) return;
      clearPendingDebounceForBoard(activeBoard.id);
      const previous = undoStack[undoStack.length - 1]!;
      const now = new Date().toISOString();
      const evaluation = evaluateGraph(previous.nodes, previous.edges);
      const updatedBoard: TrailBoard = {
        ...activeBoard,
        customPositions: buildCustomPositionsFromNodes(previous.nodes),
        textBoxes: previous.textBoxes,
        updatedAt: now,
      };

      const nodeDelta = buildGraphPersistenceDelta(nodes, previous.nodes, now);
      const edgeDelta = buildGraphPersistenceDelta(edges, previous.edges, now);

      set({
        activeBoard: updatedBoard,
        boards: boards.map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
        nodes: previous.nodes,
        edges: previous.edges,
        textBoxes: previous.textBoxes,
        evaluation,
        undoStack: undoStack.slice(0, -1),
        redoStack: pushUndoEntry(redoStack, { nodes, edges, textBoxes }),
      });

      runSafePersist(persistNodes(activeBoard.id, nodeDelta), "undo nodes");
      runSafePersist(persistEdges(activeBoard.id, edgeDelta), "undo edges");
      runSafePersist(persistBoardMeta(updatedBoard), "undo map");
    },

    redo: () => {
      const { activeBoard, boards, undoStack, redoStack, nodes, edges, textBoxes } = get();
      if (!activeBoard || redoStack.length === 0) return;
      clearPendingDebounceForBoard(activeBoard.id);
      const next = redoStack[redoStack.length - 1]!;
      const now = new Date().toISOString();
      const evaluation = evaluateGraph(next.nodes, next.edges);
      const updatedBoard: TrailBoard = {
        ...activeBoard,
        customPositions: buildCustomPositionsFromNodes(next.nodes),
        textBoxes: next.textBoxes,
        updatedAt: now,
      };

      const nodeDelta = buildGraphPersistenceDelta(nodes, next.nodes, now);
      const edgeDelta = buildGraphPersistenceDelta(edges, next.edges, now);

      set({
        activeBoard: updatedBoard,
        boards: boards.map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
        nodes: next.nodes,
        edges: next.edges,
        textBoxes: next.textBoxes,
        evaluation,
        undoStack: pushUndoEntry(undoStack, { nodes, edges, textBoxes }),
        redoStack: redoStack.slice(0, -1),
      });

      runSafePersist(persistNodes(activeBoard.id, nodeDelta), "redo nodes");
      runSafePersist(persistEdges(activeBoard.id, edgeDelta), "redo edges");
      runSafePersist(persistBoardMeta(updatedBoard), "redo map");
    },
  };
});
