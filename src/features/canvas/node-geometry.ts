import type { NodeType, TrailNode } from "@/core/dag/types";

export const NODE_ANCHOR_HALF = 28; // Half of 56x56 circular node anchor (aligns to 28px grid intersections)

export function getDefaultNodeDiameter(type?: NodeType): number {
  if (type === "root") return 62;
  if (type === "domain" || type === "milestone") return 54;
  return 46;
}

export function getEffectiveNodeDiameter(
  node?: Pick<TrailNode, "type" | "imageUrl" | "showImageAsNode" | "imageSize" | "nodeSize"> | null,
): number {
  if (node?.imageUrl && node.showImageAsNode) {
    return Math.max(48, Math.min(220, node.imageSize ?? 76));
  }
  if (node?.nodeSize) {
    return Math.max(36, Math.min(140, node.nodeSize));
  }
  return getDefaultNodeDiameter(node?.type);
}

export function getNodeBoundaryDistance(
  node:
    | Pick<TrailNode, "type" | "imageUrl" | "showImageAsNode" | "imageSize" | "nodeSize">
    | null
    | undefined,
  ux: number,
  uy: number,
): number {
  const diameter = getEffectiveNodeDiameter(node);
  const half = diameter / 2 + 2;
  if (node?.imageUrl && node.showImageAsNode) {
    const denom = Math.max(Math.abs(ux), Math.abs(uy), 0.001);
    return half / denom;
  }
  return half;
}
