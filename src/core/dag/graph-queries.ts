import type { NodeEvaluation, TrailEdge, TrailNode } from "./types";
import { isSatisfyingState } from "./unlock-engine";

export interface NodeLeverage {
  /** Locked child nodes that would become immediately unlocked if this node were completed */
  directUnlockCount: number;
  /** Total locked downstream nodes reachable from this node */
  totalLockedDescendants: number;
}

export interface QuestItem {
  node: TrailNode;
  evaluation: NodeEvaluation;
  breadcrumb: string[];
  leverage: NodeLeverage;
}

export interface ActiveQuestsBreakdown {
  inProgress: QuestItem[];
  available: QuestItem[];
  recentlyCompleted: QuestItem[];
}

/**
 * Walks upstream prerequisites to construct a compact domain path (e.g. ["Calisthenics", "Pull"]).
 */
export function getNodeBreadcrumb(
  nodeId: string,
  nodes: readonly TrailNode[],
  edges: readonly TrailEdge[],
): string[] {
  const nodeById = new Map<string, TrailNode>();
  for (const n of nodes) {
    if (n.deletedAt === null) nodeById.set(n.id, n);
  }

  const incoming = new Map<string, string[]>();
  for (const e of edges) {
    if (e.deletedAt !== null || e.edgeKind !== "prerequisite") continue;
    if (!nodeById.has(e.sourceNodeId) || !nodeById.has(e.targetNodeId)) continue;
    const list = incoming.get(e.targetNodeId);
    if (list) list.push(e.sourceNodeId);
    else incoming.set(e.targetNodeId, [e.sourceNodeId]);
  }

  const crumbs: string[] = [];
  const visited = new Set<string>([nodeId]);
  let cursor = nodeId;

  while (crumbs.length < 4) {
    const parents = incoming.get(cursor);
    if (!parents || parents.length === 0) break;

    // Prefer root/domain parents when multiple prerequisites exist
    const sortedParents = [...parents].sort((a, b) => {
      const na = nodeById.get(a)!;
      const nb = nodeById.get(b)!;
      const rank = (t: TrailNode["type"]) =>
        t === "root" ? 0 : t === "domain" ? 1 : t === "skill" ? 2 : 3;
      return rank(na.type) - rank(nb.type);
    });

    const chosenId = sortedParents[0]!;
    if (visited.has(chosenId)) break;
    visited.add(chosenId);

    const parentNode = nodeById.get(chosenId);
    if (!parentNode) break;
    crumbs.unshift(parentNode.title);
    cursor = chosenId;
  }

  return crumbs;
}

/**
 * Computes downstream unlock leverage for every active node so Active Quests can surface
 * high-impact bottleneck skills first.
 */
export function computeDownstreamLeverage(
  nodes: readonly TrailNode[],
  edges: readonly TrailEdge[],
  evaluations: Readonly<Record<string, NodeEvaluation>>,
): Record<string, NodeLeverage> {
  const activeNodes = nodes.filter((n) => n.deletedAt === null);
  const activeNodeIds = new Set(activeNodes.map((n) => n.id));
  const outgoing = new Map<string, string[]>();

  for (const n of activeNodes) {
    outgoing.set(n.id, []);
  }

  for (const e of edges) {
    if (e.deletedAt !== null || e.edgeKind !== "prerequisite") continue;
    if (!activeNodeIds.has(e.sourceNodeId) || !activeNodeIds.has(e.targetNodeId)) continue;
    outgoing.get(e.sourceNodeId)!.push(e.targetNodeId);
  }

  const result: Record<string, NodeLeverage> = {};

  for (const node of activeNodes) {
    const ev = evaluations[node.id];
    const alreadySatisfied = ev ? isSatisfyingState(ev.computedState) : false;

    let directUnlockCount = 0;
    const children = outgoing.get(node.id) ?? [];

    if (!alreadySatisfied) {
      for (const childId of children) {
        const childEval = evaluations[childId];
        if (!childEval || childEval.computedState !== "locked") continue;
        // If completing `node` adds +1 to child's satisfied prerequisites, check if it meets threshold
        if (childEval.satisfiedPrereqCount + 1 >= childEval.requiredPrereqCount) {
          directUnlockCount++;
        }
      }
    }

    // BFS for total locked descendants
    const visited = new Set<string>([node.id]);
    const queue = [...children];
    let head = 0;
    let totalLockedDescendants = 0;

    while (head < queue.length) {
      const curr = queue[head++]!;
      if (visited.has(curr)) continue;
      visited.add(curr);
      const currEval = evaluations[curr];
      if (currEval?.computedState === "locked") {
        totalLockedDescendants++;
      }
      for (const next of outgoing.get(curr) ?? []) {
        if (!visited.has(next)) {
          queue.push(next);
        }
      }
    }

    result[node.id] = {
      directUnlockCount,
      totalLockedDescendants,
    };
  }

  return result;
}

/**
 * Extracts actionable quests from the DAG for the mobile-friendly Active Quests View.
 */
export function getActiveQuests(
  nodes: readonly TrailNode[],
  edges: readonly TrailEdge[],
  evaluations: Readonly<Record<string, NodeEvaluation>>,
): ActiveQuestsBreakdown {
  const activeNodes = nodes.filter((n) => n.deletedAt === null);
  const leverageMap = computeDownstreamLeverage(activeNodes, edges, evaluations);

  const inProgress: QuestItem[] = [];
  const available: QuestItem[] = [];
  const recentlyCompleted: QuestItem[] = [];

  for (const node of activeNodes) {
    const evaluation = evaluations[node.id];
    if (!evaluation) continue;

    const item: QuestItem = {
      node,
      evaluation,
      breadcrumb: getNodeBreadcrumb(node.id, activeNodes, edges),
      leverage: leverageMap[node.id] ?? { directUnlockCount: 0, totalLockedDescendants: 0 },
    };

    if (evaluation.computedState === "in_progress") {
      inProgress.push(item);
    } else if (evaluation.computedState === "available") {
      available.push(item);
    } else if (
      evaluation.computedState === "completed" ||
      evaluation.computedState === "mastered"
    ) {
      recentlyCompleted.push(item);
    }
  }

  inProgress.sort((a, b) => {
    if (b.evaluation.progressFraction !== a.evaluation.progressFraction) {
      return b.evaluation.progressFraction - a.evaluation.progressFraction;
    }
    return b.node.updatedAt.localeCompare(a.node.updatedAt);
  });

  available.sort((a, b) => {
    if (b.leverage.directUnlockCount !== a.leverage.directUnlockCount) {
      return b.leverage.directUnlockCount - a.leverage.directUnlockCount;
    }
    if (b.leverage.totalLockedDescendants !== a.leverage.totalLockedDescendants) {
      return b.leverage.totalLockedDescendants - a.leverage.totalLockedDescendants;
    }
    if (a.node.positionY !== b.node.positionY) {
      return a.node.positionY - b.node.positionY;
    }
    return a.node.positionX - b.node.positionX;
  });

  recentlyCompleted.sort((a, b) => {
    const aTime = a.node.completedAt ?? a.node.updatedAt;
    const bTime = b.node.completedAt ?? b.node.updatedAt;
    return bTime.localeCompare(aTime);
  });

  return {
    inProgress,
    available,
    recentlyCompleted,
  };
}
