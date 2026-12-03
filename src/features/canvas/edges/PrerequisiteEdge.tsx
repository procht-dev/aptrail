"use client";

import type { ComputedState, EdgeKind, NodeType, UnlockMode } from "@/core/dag/types";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getStraightPath,
  useInternalNode,
} from "@xyflow/react";
import { X } from "lucide-react";
import { memo } from "react";
import type { SkillFlowNode } from "../nodes/SkillNodeCard";

export interface PrerequisiteEdgeData extends Record<string, unknown> {
  edgeKind: EdgeKind;
  sourceState: ComputedState;
  targetUnlockMode: UnlockMode;
  isIlluminated: boolean;
  isUpcomingHighlight: boolean;
  isPulsing: boolean;
}

export type PrerequisiteFlowEdge = Edge<PrerequisiteEdgeData, "prerequisiteEdge">;

const NODE_CONTAINER_HALF = 28; // Half of 56x56 SkillNodeCard anchor (aligns to 28px grid intersections)

function getCircleRadiusPx(type?: NodeType): number {
  if (type === "root") return 31;
  if (type === "domain" || type === "milestone") return 27;
  return 23;
}

function PrerequisiteEdgeComponent({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  selected,
  data,
}: EdgeProps<PrerequisiteFlowEdge>) {
  const deleteEdge = useBoardStore((s) => s.deleteEdge);
  const isEditMode = useUiStore((s) => s.isEditMode);
  const theme = useUiStore((s) => s.theme);
  const isDark = theme === "dark";

  const sourceInternal = useInternalNode<SkillFlowNode>(source);
  const targetInternal = useInternalNode<SkillFlowNode>(target);

  // Compute exact perimeter-to-perimeter points along the center-to-center vector
  let sx = sourceX;
  let sy = sourceY;
  let tx = targetX;
  let ty = targetY;

  if (sourceInternal && targetInternal) {
    const scx = sourceInternal.internals.positionAbsolute.x + NODE_CONTAINER_HALF;
    const scy = sourceInternal.internals.positionAbsolute.y + NODE_CONTAINER_HALF;
    const tcx = targetInternal.internals.positionAbsolute.x + NODE_CONTAINER_HALF;
    const tcy = targetInternal.internals.positionAbsolute.y + NODE_CONTAINER_HALF;

    const dx = tcx - scx;
    const dy = tcy - scy;
    const dist = Math.hypot(dx, dy);

    if (dist > 1) {
      const ux = dx / dist;
      const uy = dy / dist;
      const sourceNode = sourceInternal.data?.trailNode;
      const targetNode = targetInternal.data?.trailNode;
      const getBoundaryDist = (n: typeof sourceNode): number => {
        if (n?.imageUrl && n?.showImageAsNode) {
          const half = Math.max(48, Math.min(220, n.imageSize ?? 76)) / 2 + 2;
          const denom = Math.max(Math.abs(ux), Math.abs(uy), 0.001);
          return half / denom;
        }
        const diam = n?.nodeSize
          ? Math.max(36, Math.min(140, n.nodeSize))
          : getCircleRadiusPx(n?.type) * 2;
        return diam / 2 + 2;
      };
      const sourceR = getBoundaryDist(sourceNode);
      const targetR = getBoundaryDist(targetNode);

      sx = scx + ux * sourceR;
      sy = scy + uy * sourceR;
      tx = tcx - ux * targetR;
      ty = tcy - uy * targetR;
    }
  }

  const [edgePath, labelX, labelY] = getStraightPath({
    sourceX: sx,
    sourceY: sy,
    targetX: tx,
    targetY: ty,
  });

  const isSynergy = data?.edgeKind === "synergy";
  const isIlluminated = Boolean(data?.isIlluminated) && !isSynergy;
  const isUpcomingHighlight = Boolean(data?.isUpcomingHighlight);
  const isOptionalGate = data?.targetUnlockMode === "ANY" || data?.targetUnlockMode === "THRESHOLD";

  const activeStroke = isDark ? "#EEEEEE" : "#393E46";

  const baseColor = isUpcomingHighlight
    ? activeStroke
    : isSynergy
      ? "rgba(146, 154, 171, 0.45)"
      : isIlluminated
        ? activeStroke
        : selected
          ? activeStroke
          : isDark
            ? "rgba(146, 154, 171, 0.42)"
            : "rgba(146, 154, 171, 0.58)";

  const strokeDasharray = isSynergy
    ? "3 5"
    : !isIlluminated && !isUpcomingHighlight && isOptionalGate
      ? "5 5"
      : undefined;

  return (
    <>
      {/* Subtle architectural halo for satisfied or hovered paths */}
      {(isIlluminated || isUpcomingHighlight) && (
        <path
          d={edgePath}
          fill="none"
          stroke={isUpcomingHighlight ? "#929AAB" : activeStroke}
          strokeOpacity={isUpcomingHighlight ? 0.24 : 0.1}
          strokeWidth={isUpcomingHighlight ? 6 : 5}
          strokeLinecap="round"
        />
      )}

      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: baseColor,
          strokeWidth: isUpcomingHighlight ? 2.2 : isIlluminated ? 1.9 : selected ? 1.9 : 1.45,
          strokeDasharray,
          transition: "stroke 200ms ease, stroke-width 180ms ease",
        }}
      />

      {/* Minimalist directional pulse on unlock or hover */}
      {(data?.isPulsing || isUpcomingHighlight) && (
        <path
          d={edgePath}
          fill="none"
          stroke={activeStroke}
          strokeWidth={2.4}
          strokeLinecap="round"
          className="animate-wire-pulse pointer-events-none"
        />
      )}

      {selected && isEditMode && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: "all",
            }}
            className="nodrag nopan z-30"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                deleteEdge(id);
              }}
              title="Remove connection"
              aria-label="Remove connection"
              className="flex h-6 w-6 items-center justify-center rounded-full border border-[#393E46]/20 bg-white text-[#393E46] shadow-[0_4px_12px_rgba(57,62,70,0.14)] hover:border-red-500/40 hover:bg-red-50 hover:text-red-600 dark:border-[#F7F7F7]/18 dark:bg-[#2B2F36] dark:text-[#F7F7F7] dark:hover:bg-red-950/60 dark:hover:text-red-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const PrerequisiteEdge = memo(PrerequisiteEdgeComponent);
