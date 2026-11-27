import type { LayoutDirection, TrailEdge, TrailNode } from "@/core/dag/types";
import ELK from "elkjs/lib/elk.bundled.js";

let elkInstance: ELK | null = null;

function getElk(): ELK {
  if (!elkInstance) {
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
 * Computes collision-free layered DAG positions using ELK's Sugiyama algorithm.
 */
export async function computeAutoLayoutPositions(
  nodes: readonly TrailNode[],
  edges: readonly TrailEdge[],
  direction: LayoutDirection = "TB",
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

  const elk = getElk();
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
