import type { LayoutDirection, TrailEdge, TrailNode } from "@/core/dag/types";

type ElkInstance = InstanceType<typeof import("elkjs/lib/elk.bundled.js").default>;
let elkInstance: ElkInstance | null = null;

async function getElk(): Promise<ElkInstance> {
  if (!elkInstance) {
    const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
    elkInstance = new ELK();
  }
  return elkInstance;
}

/**
 * Circular nodes use an 84x84 anchor box with floating top labels,
 * so we allocate generous spacing for crisp symmetric trails.
 */
function getNodeDimensions(type: TrailNode["type"]): { width: number; height: number } {
  if (type === "root") return { width: 96, height: 96 };
  if (type === "domain") return { width: 88, height: 88 };
  return { width: 84, height: 84 };
}

/**
 * Computes a radial outward layout where the main/root node sits at the center
 * and child paths radiate outwards in concentric rings without overlap.
 */
function computeRadialPositions(
  activeNodes: readonly TrailNode[],
  activeEdges: readonly TrailEdge[],
): Record<string, { x: number; y: number }> {
  const childrenMap = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const n of activeNodes) {
    childrenMap.set(n.id, []);
    inDegree.set(n.id, 0);
  }

  for (const e of activeEdges) {
    childrenMap.get(e.sourceNodeId)?.push(e.targetNodeId);
    inDegree.set(e.targetNodeId, (inDegree.get(e.targetNodeId) ?? 0) + 1);
  }

  const roots = activeNodes.filter((n) => (inDegree.get(n.id) ?? 0) === 0);
  const startNodes = roots.length > 0 ? roots : [activeNodes[0]!];

  // Build spanning tree via BFS so DAG diamonds get a clean primary parent for angular placement
  const treeChildren = new Map<string, string[]>();
  const visited = new Set<string>();
  const queue: string[] = [];

  for (const r of startNodes) {
    visited.add(r.id);
    treeChildren.set(r.id, []);
    queue.push(r.id);
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++]!;
    for (const next of childrenMap.get(curr) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        treeChildren.set(next, []);
        treeChildren.get(curr)!.push(next);
        queue.push(next);
      }
    }
  }

  // Attach any disconnected nodes to the first root
  for (const n of activeNodes) {
    if (!visited.has(n.id)) {
      visited.add(n.id);
      treeChildren.set(n.id, []);
      treeChildren.get(startNodes[0]!.id)!.push(n.id);
    }
  }

  // Count subtree leaf weights for proportional angular sectors
  const leafWeight = new Map<string, number>();
  const computeWeight = (id: string): number => {
    const kids = treeChildren.get(id) ?? [];
    if (kids.length === 0) {
      leafWeight.set(id, 1);
      return 1;
    }
    let sum = 0;
    for (const k of kids) {
      sum += computeWeight(k);
    }
    leafWeight.set(id, sum);
    return sum;
  };

  for (const r of startNodes) {
    computeWeight(r.id);
  }

  const positions: Record<string, { x: number; y: number }> = {};
  const RING_STEP = 195;

  const placeSubtree = (id: string, depth: number, angleStart: number, angleEnd: number) => {
    const midAngle = (angleStart + angleEnd) / 2;
    const radius = depth === 0 ? 0 : depth * RING_STEP;
    positions[id] = {
      x: Math.round(Math.cos(midAngle) * radius),
      y: Math.round(Math.sin(midAngle) * radius),
    };

    const kids = treeChildren.get(id) ?? [];
    if (kids.length === 0) return;

    const totalWeight = kids.reduce((acc, k) => acc + (leafWeight.get(k) ?? 1), 0);
    let cursor = angleStart;
    for (const k of kids) {
      const share = ((leafWeight.get(k) ?? 1) / totalWeight) * (angleEnd - angleStart);
      placeSubtree(k, depth + 1, cursor, cursor + share);
      cursor += share;
    }
  };

  if (startNodes.length === 1) {
    placeSubtree(startNodes[0]!.id, 0, -Math.PI / 2, (Math.PI * 3) / 2);
  } else {
    const totalWeight = startNodes.reduce((acc, r) => acc + (leafWeight.get(r.id) ?? 1), 0);
    let cursor = -Math.PI / 2;
    for (const r of startNodes) {
      const share = ((leafWeight.get(r.id) ?? 1) / totalWeight) * (Math.PI * 2);
      placeSubtree(r.id, 1, cursor, cursor + share);
      cursor += share;
    }
  }

  return positions;
}

/**
 * Computes collision-free DAG positions:
 * - "RADIAL": outward concentric rings radiating from the main node
 * - "TB" / "LR": ELK's Sugiyama layered algorithm
 */
export async function computeAutoLayoutPositions(
  nodes: readonly TrailNode[],
  edges: readonly TrailEdge[],
  direction: LayoutDirection = "RADIAL",
): Promise<Record<string, { x: number; y: number }>> {
  const activeNodes = nodes.filter((n) => n.deletedAt === null);
  const activeIds = new Set(activeNodes.map((n) => n.id));
  const activeEdges = edges.filter(
    (e) =>
      e.deletedAt === null &&
      e.edgeKind === "prerequisite" &&
      activeIds.has(e.sourceNodeId) &&
      activeIds.has(e.targetNodeId),
  );

  if (activeNodes.length === 0) return {};

  if (direction === "RADIAL" || direction === "CUSTOM") {
    return computeRadialPositions(activeNodes, activeEdges);
  }

  const elk = await getElk();
  const layoutResult = await elk.layout({
    id: "aptrail-root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": direction === "LR" ? "RIGHT" : "DOWN",
      "elk.layered.spacing.nodeNodeBetweenLayers": direction === "LR" ? "175" : "145",
      "elk.spacing.nodeNode": direction === "LR" ? "115" : "130",
      "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
      "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      "elk.padding": "[top=80,left=80,bottom=80,right=80]",
    },
    children: activeNodes.map((node) => {
      const dims = getNodeDimensions(node.type);
      return {
        id: node.id,
        width: dims.width,
        height: dims.height,
      };
    }),
    edges: activeEdges.map((edge) => ({
      id: edge.id,
      sources: [edge.sourceNodeId],
      targets: [edge.targetNodeId],
    })),
  });

  const positions: Record<string, { x: number; y: number }> = {};
  for (const child of layoutResult.children ?? []) {
    positions[child.id] = {
      x: Math.round(child.x ?? 0),
      y: Math.round(child.y ?? 0),
    };
  }
  return positions;
}
