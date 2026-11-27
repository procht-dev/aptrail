import { topologicalSort } from "./cycle-detection";
import type {
  ComputedState,
  GraphEvaluationResult,
  NodeEvaluation,
  TrailEdge,
  TrailNode,
} from "./types";

export function isSatisfyingState(state: ComputedState): boolean {
  return state === "completed" || state === "mastered";
}

export function computeNodeMetricSummary(node: TrailNode): {
  progressFraction: number;
  progressLabel: string | null;
  hasPartialWork: boolean;
} {
  const isDone = node.manualStatus === "completed" || node.manualStatus === "mastered";
  const cfg = node.metricConfig;

  if (cfg.kind === "numeric") {
    const safeTarget = Math.max(1, cfg.target);
    const clampedCurrent = Math.max(0, Math.min(cfg.current, safeTarget));
    const fraction = isDone ? 1 : clampedCurrent / safeTarget;
    const unitSuffix = cfg.unit.trim() ? ` ${cfg.unit.trim()}` : "";
    return {
      progressFraction: fraction,
      progressLabel: `${cfg.current} / ${safeTarget}${unitSuffix}`,
      hasPartialWork: cfg.current > 0,
    };
  }

  if (cfg.kind === "checklist") {
    const total = cfg.items.length;
    if (total === 0) {
      return {
        progressFraction: isDone ? 1 : 0,
        progressLabel: null,
        hasPartialWork: false,
      };
    }
    const doneCount = cfg.items.filter((item) => item.completed).length;
    return {
      progressFraction: isDone ? 1 : doneCount / total,
      progressLabel: `${doneCount} / ${total}`,
      hasPartialWork: doneCount > 0,
    };
  }

  return {
    progressFraction: isDone ? 1 : node.manualStatus === "in_progress" ? 0.5 : 0,
    progressLabel: null,
    hasPartialWork: false,
  };
}

function computeRequiredPrereqCount(node: TrailNode, totalPrereqCount: number): number {
  if (totalPrereqCount === 0) return 0;
  if (node.unlockMode === "ALL") return totalPrereqCount;
  if (node.unlockMode === "ANY") return 1;
  const clamped = Math.max(1, Math.min(Math.floor(node.unlockThreshold || 1), totalPrereqCount));
  return clamped;
}

/**
 * Evaluates the entire DAG in a single O(V + E) topological pass.
 * Preserves `manualStatus` separately from `computedState` so upstream edits
 * never destroy downstream user progress.
 */
export function evaluateGraph(
  nodes: readonly TrailNode[],
  edges: readonly TrailEdge[],
  previousEvaluations?: Readonly<Record<string, NodeEvaluation>>,
): GraphEvaluationResult {
  const activeNodes = nodes.filter((n) => n.deletedAt === null);
  const nodeById = new Map<string, TrailNode>(activeNodes.map((n) => [n.id, n]));

  const incomingPrereqEdges = new Map<string, TrailEdge[]>();
  for (const node of activeNodes) {
    incomingPrereqEdges.set(node.id, []);
  }

  const seenPairs = new Set<string>();
  const activeEdges = edges.filter(
    (e) => e.deletedAt === null && nodeById.has(e.sourceNodeId) && nodeById.has(e.targetNodeId),
  );

  for (const edge of activeEdges) {
    if (edge.edgeKind !== "prerequisite") continue;
    const pairKey = `${edge.sourceNodeId}->${edge.targetNodeId}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    incomingPrereqEdges.get(edge.targetNodeId)!.push(edge);
  }

  const { isValidDag, order, cycleNodeIds } = topologicalSort(activeNodes, activeEdges);
  const evaluations: Record<string, NodeEvaluation> = {};

  for (const nodeId of order) {
    const node = nodeById.get(nodeId)!;
    const incoming = incomingPrereqEdges.get(nodeId) ?? [];
    const totalPrereqCount = incoming.length;

    let satisfiedPrereqCount = 0;
    for (const edge of incoming) {
      const parentEval = evaluations[edge.sourceNodeId];
      if (parentEval && isSatisfyingState(parentEval.computedState)) {
        satisfiedPrereqCount++;
      }
    }

    const requiredPrereqCount = computeRequiredPrereqCount(node, totalPrereqCount);
    const isTopologicallyUnlocked =
      node.forceUnlocked || totalPrereqCount === 0 || satisfiedPrereqCount >= requiredPrereqCount;

    const { progressFraction, progressLabel, hasPartialWork } = computeNodeMetricSummary(node);
    const hasPriorUserEffort = node.manualStatus !== "idle" || hasPartialWork;

    let computedState: ComputedState;
    if (!isTopologicallyUnlocked) {
      computedState = "locked";
    } else if (node.manualStatus === "mastered") {
      computedState = "mastered";
    } else if (node.manualStatus === "completed") {
      computedState = "completed";
    } else if (node.manualStatus === "in_progress" || hasPartialWork) {
      computedState = "in_progress";
    } else {
      computedState = "available";
    }

    evaluations[nodeId] = {
      nodeId,
      computedState,
      isTopologicallyUnlocked,
      isPausedWithProgress: !isTopologicallyUnlocked && hasPriorUserEffort,
      satisfiedPrereqCount,
      totalPrereqCount,
      requiredPrereqCount,
      progressFraction,
      progressLabel,
    };
  }

  // Safely lock any nodes trapped in an invalid cycle so UI never crashes
  for (const cycleId of cycleNodeIds) {
    const node = nodeById.get(cycleId)!;
    const incoming = incomingPrereqEdges.get(cycleId) ?? [];
    const { progressFraction, progressLabel, hasPartialWork } = computeNodeMetricSummary(node);
    evaluations[cycleId] = {
      nodeId: cycleId,
      computedState: "locked",
      isTopologicallyUnlocked: false,
      isPausedWithProgress: node.manualStatus !== "idle" || hasPartialWork,
      satisfiedPrereqCount: 0,
      totalPrereqCount: incoming.length,
      requiredPrereqCount: computeRequiredPrereqCount(node, incoming.length),
      progressFraction,
      progressLabel,
    };
  }

  const illuminatedEdgeIds: string[] = [];
  const newlyUnlockedNodeIds: string[] = [];
  const newlyUnlockedEdgeIds: string[] = [];

  if (previousEvaluations) {
    for (const node of activeNodes) {
      const prev = previousEvaluations[node.id];
      const curr = evaluations[node.id];
      if (prev && curr && prev.computedState === "locked" && curr.computedState !== "locked") {
        newlyUnlockedNodeIds.push(node.id);
      }
    }
  }

  const newlyUnlockedSet = new Set(newlyUnlockedNodeIds);

  for (const edge of activeEdges) {
    if (edge.edgeKind !== "prerequisite") continue;
    const sourceEval = evaluations[edge.sourceNodeId];
    if (sourceEval && isSatisfyingState(sourceEval.computedState)) {
      illuminatedEdgeIds.push(edge.id);

      const prevSourceEval = previousEvaluations?.[edge.sourceNodeId];
      const wasSourceSatisfied = prevSourceEval
        ? isSatisfyingState(prevSourceEval.computedState)
        : false;
      if (previousEvaluations && (!wasSourceSatisfied || newlyUnlockedSet.has(edge.targetNodeId))) {
        newlyUnlockedEdgeIds.push(edge.id);
      }
    }
  }

  let completedCount = 0;
  for (const node of activeNodes) {
    const ev = evaluations[node.id];
    if (ev && isSatisfyingState(ev.computedState)) {
      completedCount++;
    }
  }

  const totalActiveCount = activeNodes.length;
  const completionPercentage =
    totalActiveCount === 0 ? 0 : Math.round((completedCount / totalActiveCount) * 100);

  return {
    isValidDag,
    cycleNodeIds,
    topologicalOrder: order,
    evaluations,
    newlyUnlockedNodeIds,
    newlyUnlockedEdgeIds,
    illuminatedEdgeIds,
    completionPercentage,
    completedCount,
    totalActiveCount,
  };
}
