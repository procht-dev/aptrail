import type { ProgressLog, TrailBoard, TrailEdge, TrailNode } from "@/core/dag/types";
import Dexie, { type EntityTable } from "dexie";

export interface SyncOutboxRecord {
  seq?: number;
  boardId: string;
  entityType: "board" | "node" | "edge" | "log";
  entityId: string;
  operation: "upsert" | "delete";
  createdAt: string;
}

export class AptrailDatabase extends Dexie {
  boards!: EntityTable<TrailBoard, "id">;
  nodes!: EntityTable<TrailNode, "id">;
  edges!: EntityTable<TrailEdge, "id">;
  progressLogs!: EntityTable<ProgressLog, "id">;
  syncOutbox!: EntityTable<SyncOutboxRecord, "seq">;

  constructor() {
    super("aptrail_local_v1");
    this.version(1).stores({
      boards: "id, updatedAt, deletedAt",
      nodes: "id, boardId, updatedAt, deletedAt",
      edges: "id, boardId, [boardId+sourceNodeId+targetNodeId], updatedAt, deletedAt",
      progressLogs: "id, boardId, nodeId, loggedAt",
      syncOutbox: "++seq, boardId, entityType, entityId, createdAt",
    });
  }
}

let dbSingleton: AptrailDatabase | null = null;

export function getLocalDb(): AptrailDatabase | null {
  if (typeof window === "undefined") return null;
  if (!dbSingleton) {
    dbSingleton = new AptrailDatabase();
  }
  return dbSingleton;
}
