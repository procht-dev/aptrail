import type { TrailNode } from "./types";

/**
 * Computes the full set of records to write to IndexedDB when restoring a history snapshot:
 * - Restores all target snapshot records with `deletedAt: null`
 * - Tombstones (`deletedAt: now`) any record that exists in `currentItems` but not in `targetItems`
 *   so undone/redone node & edge additions never resurrect on page reload.
 */
export function buildGraphPersistenceDelta<
  T extends { id: string; deletedAt: string | null; updatedAt: string },
>(currentItems: readonly T[], targetItems: readonly T[], now: string): T[] {
  const targetIds = new Set(targetItems.map((item) => item.id));
  const delta: T[] = [];

  for (const item of targetItems) {
    delta.push({
      ...item,
      deletedAt: null,
      updatedAt: now,
    });
  }

  for (const curr of currentItems) {
    if (!targetIds.has(curr.id)) {
      delta.push({
        ...curr,
        deletedAt: now,
        updatedAt: now,
      });
    }
  }

  return delta;
}

export function buildCustomPositionsFromNodes(
  nodes: readonly TrailNode[],
): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};
  for (const n of nodes) {
    if (n.deletedAt === null) {
      positions[n.id] = { x: n.positionX, y: n.positionY };
    }
  }
  return positions;
}
