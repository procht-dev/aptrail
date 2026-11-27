import type { EdgeKind, EdgeValidationResult, TrailEdge, TrailNode } from "./types";

/**
 * Validates whether adding `sourceNodeId -> targetNodeId` preserves DAG invariants.
 * Runs in O(V + E) time using BFS reachability along active prerequisite edges.
 */
export function canCreateEdge(
  nodes: readonly TrailNode[],
  edges: readonly TrailEdge[],
  sourceNodeId: string,
  targetNodeId: string,
  edgeKind: EdgeKind = "prerequisite",
): EdgeValidationResult {
  if (sourceNodeId === targetNodeId) {
    return { allowed: false, reason: "self_loop", cyclePath: [sourceNodeId, targetNodeId] };
  }

  const activeNodeIds = new Set<string>();
  for (const node of nodes) {
    if (node.deletedAt === null) {
      activeNodeIds.add(node.id);
    }
  }

  if (!activeNodeIds.has(sourceNodeId) || !activeNodeIds.has(targetNodeId)) {
    return { allowed: false, reason: "missing_node" };
  }

  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.deletedAt !== null) continue;
    if (!activeNodeIds.has(edge.sourceNodeId) || !activeNodeIds.has(edge.targetNodeId)) continue;

    if (edge.sourceNodeId === sourceNodeId && edge.targetNodeId === targetNodeId) {
      return { allowed: false, reason: "duplicate_edge" };
    }

    if (edge.edgeKind === "prerequisite") {
      const list = adjacency.get(edge.sourceNodeId);
      if (list) {
        list.push(edge.targetNodeId);
      } else {
        adjacency.set(edge.sourceNodeId, [edge.targetNodeId]);
      }
    }
  }

  // Synergy edges are visual references and do not participate in prerequisite gating
  if (edgeKind !== "prerequisite") {
    return { allowed: true };
  }

  // BFS from targetNodeId: if we can reach sourceNodeId, adding source -> target creates a cycle
  const queue: string[] = [targetNodeId];
  const parentMap = new Map<string, string | null>([[targetNodeId, null]]);
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++]!;
    if (current === sourceNodeId) {
      const path: string[] = [];
      let cursor: string | null = sourceNodeId;
      while (cursor !== null) {
        path.push(cursor);
        cursor = parentMap.get(cursor) ?? null;
      }
      path.reverse();
      path.push(targetNodeId);
      return { allowed: false, reason: "cycle", cyclePath: path };
    }

    const neighbors = adjacency.get(current);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (!parentMap.has(next)) {
        parentMap.set(next, current);
        queue.push(next);
      }
    }
  }

  return { allowed: true };
}

export interface TopologicalSortResult {
  isValidDag: boolean;
  order: string[];
  cycleNodeIds: string[];
}

/**
 * Kahn's algorithm over active nodes and active `prerequisite` edges.
 * Deterministically ordered by node ID tie-breaking.
 */
export function topologicalSort(
  nodes: readonly TrailNode[],
  edges: readonly TrailEdge[],
): TopologicalSortResult {
  const activeNodes = nodes.filter((n) => n.deletedAt === null);
  const activeNodeIds = new Set(activeNodes.map((n) => n.id));

  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();

  for (const node of activeNodes) {
    inDegree.set(node.id, 0);
    outgoing.set(node.id, []);
  }

  const seenPairs = new Set<string>();
  for (const edge of edges) {
    if (edge.deletedAt !== null || edge.edgeKind !== "prerequisite") continue;
    if (!activeNodeIds.has(edge.sourceNodeId) || !activeNodeIds.has(edge.targetNodeId)) continue;

    const pairKey = `${edge.sourceNodeId}->${edge.targetNodeId}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    outgoing.get(edge.sourceNodeId)!.push(edge.targetNodeId);
    inDegree.set(edge.targetNodeId, (inDegree.get(edge.targetNodeId) ?? 0) + 1);
  }

  // Sort outgoing lists for deterministic evaluation
  for (const list of outgoing.values()) {
    list.sort();
  }

  const ready: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) {
      ready.push(id);
    }
  }
  ready.sort();

  const order: string[] = [];
  while (ready.length > 0) {
    const current = ready.shift()!;
    order.push(current);

    for (const next of outgoing.get(current) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) {
        ready.push(next);
        ready.sort();
      }
    }
  }

  if (order.length === activeNodes.length) {
    return {
      isValidDag: true,
      order,
      cycleNodeIds: [],
    };
  }

  const orderedSet = new Set(order);
  const cycleNodeIds = activeNodes
    .map((n) => n.id)
    .filter((id) => !orderedSet.has(id))
    .sort();

  return {
    isValidDag: false,
    order,
    cycleNodeIds,
  };
}
