import type { ProgressLog, TrailBoard, TrailEdge, TrailNode } from "@/core/dag/types";
import { getLocalDb } from "./dexie";

export async function listStoredBoards(): Promise<TrailBoard[]> {
  const db = getLocalDb();
  if (!db) return [];
  const all = await db.boards.toArray();
  return all
    .filter((b) => b.deletedAt === null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function loadStoredBoardBundle(boardId: string): Promise<{
  board: TrailBoard | null;
  nodes: TrailNode[];
  edges: TrailEdge[];
  logs: ProgressLog[];
}> {
  const db = getLocalDb();
  if (!db) return { board: null, nodes: [], edges: [], logs: [] };

  const [board, nodes, edges, logs] = await Promise.all([
    db.boards.get(boardId),
    db.nodes.where("boardId").equals(boardId).toArray(),
    db.edges.where("boardId").equals(boardId).toArray(),
    db.progressLogs.where("boardId").equals(boardId).toArray(),
  ]);

  return {
    board: board && board.deletedAt === null ? board : null,
    nodes: nodes.filter((n) => n.deletedAt === null),
    edges: edges.filter((e) => e.deletedAt === null),
    logs: logs.sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)),
  };
}

export async function persistFullBoardBundle(
  board: TrailBoard,
  nodes: TrailNode[],
  edges: TrailEdge[],
): Promise<void> {
  const db = getLocalDb();
  if (!db) return;

  await db.transaction("rw", db.boards, db.nodes, db.edges, db.syncOutbox, async () => {
    await db.boards.put(board);
    if (nodes.length > 0) {
      await db.nodes.bulkPut(nodes);
    }
    if (edges.length > 0) {
      await db.edges.bulkPut(edges);
    }
    await db.syncOutbox.where("entityId").equals(board.id).delete();
    await db.syncOutbox.add({
      boardId: board.id,
      entityType: "board",
      entityId: board.id,
      operation: "upsert",
      createdAt: new Date().toISOString(),
    });
  });
}

export async function persistBoardMeta(board: TrailBoard): Promise<void> {
  const db = getLocalDb();
  if (!db) return;
  await db.boards.put(board);
}

export async function persistNodes(boardId: string, nodes: TrailNode[]): Promise<void> {
  const db = getLocalDb();
  if (!db || nodes.length === 0) return;
  await db.transaction("rw", db.nodes, db.syncOutbox, async () => {
    await db.nodes.bulkPut(nodes);
    const now = new Date().toISOString();
    const ids = nodes.map((n) => n.id);
    await db.syncOutbox.where("entityId").anyOf(ids).delete();
    await db.syncOutbox.bulkAdd(
      nodes.map((n) => ({
        boardId,
        entityType: "node" as const,
        entityId: n.id,
        operation: n.deletedAt ? ("delete" as const) : ("upsert" as const),
        createdAt: now,
      })),
    );
  });
}

export async function persistEdges(boardId: string, edges: TrailEdge[]): Promise<void> {
  const db = getLocalDb();
  if (!db || edges.length === 0) return;
  await db.transaction("rw", db.edges, db.syncOutbox, async () => {
    await db.edges.bulkPut(edges);
    const now = new Date().toISOString();
    const ids = edges.map((e) => e.id);
    await db.syncOutbox.where("entityId").anyOf(ids).delete();
    await db.syncOutbox.bulkAdd(
      edges.map((e) => ({
        boardId,
        entityType: "edge" as const,
        entityId: e.id,
        operation: e.deletedAt ? ("delete" as const) : ("upsert" as const),
        createdAt: now,
      })),
    );
  });
}

export async function persistProgressLog(log: ProgressLog): Promise<void> {
  const db = getLocalDb();
  if (!db) return;
  await db.progressLogs.put(log);
}

export async function softDeleteStoredBoard(boardId: string): Promise<void> {
  const db = getLocalDb();
  if (!db) return;
  const now = new Date().toISOString();
  await db.boards.update(boardId, { deletedAt: now, updatedAt: now });
}
