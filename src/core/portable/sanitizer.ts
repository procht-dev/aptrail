import { canCreateEdge } from "../dag/cycle-detection";
import type { MetricConfig, TrailBoard, TrailEdge, TrailNode, TrailTextBox } from "../dag/types";
import { createUlid } from "../ulid";
import {
  type AptrailPortableDocument,
  AptrailPortableSchema,
  isSafeHttpUrl,
  isSafeImageUrl,
} from "./schema";

export function exportBoardToPortableJson(
  board: TrailBoard,
  nodes: readonly TrailNode[],
  edges: readonly TrailEdge[],
  options: { includeProgress?: boolean } = { includeProgress: true },
): AptrailPortableDocument {
  const includeProgress = options.includeProgress ?? true;
  const activeNodes = nodes.filter((n) => n.deletedAt === null);
  const activeNodeIds = new Set(activeNodes.map((n) => n.id));
  const activeEdges = edges.filter(
    (e) =>
      e.deletedAt === null &&
      activeNodeIds.has(e.sourceNodeId) &&
      activeNodeIds.has(e.targetNodeId),
  );

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    board: {
      title: board.title,
      description: board.description,
      icon: board.icon,
      layoutDirection: board.layoutDirection,
    },
    nodes: activeNodes.map((n) => {
      const resetMetric: MetricConfig =
        n.metricConfig.kind === "numeric"
          ? { ...n.metricConfig, current: includeProgress ? n.metricConfig.current : 0 }
          : n.metricConfig.kind === "checklist"
            ? {
                kind: "checklist",
                items: n.metricConfig.items.map((item) => ({
                  ...item,
                  completed: includeProgress ? item.completed : false,
                })),
              }
            : { kind: "boolean" };

      return {
        id: n.id,
        type: n.type,
        customLabel: n.customLabel ?? "",
        title: n.title,
        summary: n.summary,
        notesMd: n.notesMd,
        iconName: n.iconName ?? null,
        iconImageUrl: n.iconImageUrl ?? null,
        imageUrl: n.imageUrl ?? null,
        showImageAsNode: n.showImageAsNode ?? false,
        imageSize: n.imageSize ?? 76,
        nodeSize: n.nodeSize,
        positionX: Math.round(n.positionX),
        positionY: Math.round(n.positionY),
        unlockMode: n.unlockMode,
        unlockThreshold: n.unlockThreshold,
        manualStatus: includeProgress ? n.manualStatus : "idle",
        forceUnlocked: includeProgress ? n.forceUnlocked : false,
        metricConfig: resetMetric,
        resources: n.resources,
        xpWeight: n.xpWeight,
        completedAt: includeProgress ? n.completedAt : null,
      };
    }),
    edges: activeEdges.map((e) => ({
      id: e.id,
      sourceNodeId: e.sourceNodeId,
      targetNodeId: e.targetNodeId,
      edgeKind: e.edgeKind,
      label: e.label,
    })),
    textBoxes: (board.textBoxes ?? []).map((tb) => ({
      id: tb.id,
      text: tb.text,
      positionX: Math.round(tb.positionX),
      positionY: Math.round(tb.positionY),
      width: Math.round(tb.width),
      height: tb.height !== undefined ? Math.round(tb.height) : undefined,
      fontSize: tb.fontSize ?? "md",
    })),
  };
}

export interface ImportedBoardBundle {
  board: TrailBoard;
  nodes: TrailNode[];
  edges: TrailEdge[];
  needsAutoLayout: boolean;
  prunedCyclicEdgeCount: number;
}

/**
 * Parses and sanitizes an external `.aptrail.json` payload:
 * 1. Validates structure via Zod
 * 2. Remaps every node/edge ID to fresh monotonic ULIDs
 * 3.incrementally validates edges via `canCreateEdge`, pruning any back-edge cycles
 */
export function sanitizeAndInstantiatePortableBoard(rawInput: unknown): ImportedBoardBundle {
  const parsed = AptrailPortableSchema.parse(rawInput);
  const now = new Date().toISOString();
  const boardId = createUlid();

  const idMap = new Map<string, string>();
  for (const n of parsed.nodes) {
    idMap.set(n.id, createUlid());
  }

  let missingCoordinates = false;
  const nodes: TrailNode[] = parsed.nodes.map((n, index) => {
    if (typeof n.positionX !== "number" || typeof n.positionY !== "number") {
      missingCoordinates = true;
    }
    return {
      id: idMap.get(n.id)!,
      boardId,
      type: n.type,
      customLabel: n.customLabel ?? "",
      title: n.title,
      summary: n.summary,
      notesMd: n.notesMd,
      iconName: n.iconName ?? null,
      iconImageUrl: n.iconImageUrl && isSafeImageUrl(n.iconImageUrl) ? n.iconImageUrl : null,
      imageUrl: n.imageUrl && isSafeImageUrl(n.imageUrl) ? n.imageUrl : null,
      showImageAsNode: n.showImageAsNode ?? false,
      imageSize: n.imageSize ?? 76,
      nodeSize: n.nodeSize,
      positionX: n.positionX ?? (index % 4) * 280,
      positionY: n.positionY ?? Math.floor(index / 4) * 160,
      unlockMode: n.unlockMode,
      unlockThreshold: n.unlockThreshold,
      manualStatus: n.manualStatus,
      forceUnlocked: n.forceUnlocked,
      metricConfig: n.metricConfig,
      resources: n.resources.filter((r) => isSafeHttpUrl(r.url)),
      xpWeight: n.xpWeight,
      completedAt: n.completedAt,
      updatedAt: now,
      deletedAt: null,
    };
  });

  const acceptedEdges: TrailEdge[] = [];
  let prunedCyclicEdgeCount = 0;

  for (const rawEdge of parsed.edges) {
    const sourceNodeId = idMap.get(rawEdge.sourceNodeId);
    const targetNodeId = idMap.get(rawEdge.targetNodeId);
    if (!sourceNodeId || !targetNodeId) continue;

    const check = canCreateEdge(nodes, acceptedEdges, sourceNodeId, targetNodeId, rawEdge.edgeKind);
    if (!check.allowed) {
      prunedCyclicEdgeCount++;
      continue;
    }

    acceptedEdges.push({
      id: createUlid(),
      boardId,
      sourceNodeId,
      targetNodeId,
      edgeKind: rawEdge.edgeKind,
      label: rawEdge.label,
      updatedAt: now,
      deletedAt: null,
    });
  }

  const textBoxes: TrailTextBox[] = (parsed.textBoxes ?? []).map((tb) => ({
    id: createUlid(),
    text: tb.text,
    positionX: tb.positionX,
    positionY: tb.positionY,
    width: tb.width,
    height: tb.height,
    fontSize: tb.fontSize ?? "md",
    updatedAt: now,
  }));

  const board: TrailBoard = {
    id: boardId,
    title: parsed.board.title,
    description: parsed.board.description,
    icon: parsed.board.icon,
    layoutDirection: parsed.board.layoutDirection,
    customPositions: undefined,
    textBoxes,
    viewport: { x: 0, y: 0, zoom: 0.9 },
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    deletedAt: null,
  };

  return {
    board,
    nodes,
    edges: acceptedEdges,
    needsAutoLayout: missingCoordinates,
    prunedCyclicEdgeCount,
  };
}
