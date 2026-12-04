"use client";

import type { ComputedState, EdgeKind, UnlockMode } from "@/core/dag/types";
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
import { memo, useEffect, useRef, useState } from "react";
import { NODE_ANCHOR_HALF, getNodeBoundaryDistance } from "../node-geometry";
import type { SkillFlowNode } from "../nodes/SkillNodeCard";

export interface PrerequisiteEdgeData extends Record<string, unknown> {
  edgeKind: EdgeKind;
  sourceState: ComputedState;
  targetUnlockMode: UnlockMode;
  isIlluminated: boolean;
  isPulsing: boolean;
}

export type PrerequisiteFlowEdge = Edge<PrerequisiteEdgeData, "prerequisiteEdge">;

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
  const isUpcomingHighlight = useUiStore(
    (s) => data?.edgeKind === "prerequisite" && (s.hoveredNodeId ?? s.selectedNodeId) === source,
  );
  const isDark = theme === "dark";
  const [isEdgeHovered, setIsEdgeHovered] = useState(false);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleEdgeEnter = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setIsEdgeHovered(true);
  };

  useEffect(
    () => () => {
      if (leaveTimerRef.current) {
        clearTimeout(leaveTimerRef.current);
      }
    },
    [],
  );

  const handleEdgeLeave = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
    }
    leaveTimerRef.current = setTimeout(() => {
      setIsEdgeHovered(false);
    }, 160);
  };

  const sourceInternal = useInternalNode<SkillFlowNode>(source);
  const targetInternal = useInternalNode<SkillFlowNode>(target);

  // Compute exact perimeter-to-perimeter points along the center-to-center vector
  let sx = sourceX;
  let sy = sourceY;
  let tx = targetX;
  let ty = targetY;

  if (sourceInternal && targetInternal) {
    const scx = sourceInternal.internals.positionAbsolute.x + NODE_ANCHOR_HALF;
    const scy = sourceInternal.internals.positionAbsolute.y + NODE_ANCHOR_HALF;
    const tcx = targetInternal.internals.positionAbsolute.x + NODE_ANCHOR_HALF;
    const tcy = targetInternal.internals.positionAbsolute.y + NODE_ANCHOR_HALF;

    const dx = tcx - scx;
    const dy = tcy - scy;
    const dist = Math.hypot(dx, dy);

    if (dist > 1) {
      const ux = dx / dist;
      const uy = dy / dist;
      const sourceNode = sourceInternal.data?.trailNode;
      const targetNode = targetInternal.data?.trailNode;
      const sourceR = getNodeBoundaryDistance(sourceNode, ux, uy);
      const targetR = getNodeBoundaryDistance(targetNode, ux, uy);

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
  const isOptionalGate = data?.targetUnlockMode === "ANY" || data?.targetUnlockMode === "THRESHOLD";

  const activeStroke = isDark ? "#EEEEEE" : "#393E46";

  const showRemoveBtn = isEditMode && (selected || isEdgeHovered);

  const baseColor = isUpcomingHighlight
    ? activeStroke
    : isSynergy
      ? "rgba(146, 154, 171, 0.45)"
      : isIlluminated
        ? activeStroke
        : selected || (isEditMode && isEdgeHovered)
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
          strokeWidth: isUpcomingHighlight
            ? 2.2
            : isIlluminated || selected || (isEditMode && isEdgeHovered)
              ? 1.9
              : 1.45,
          strokeDasharray,
          transition: "stroke 200ms ease, stroke-width 180ms ease",
        }}
      />

      {/* Wide invisible hit target so hovering any edge in Edit mode reliably reveals "X" */}
      {isEditMode && (
        <path
          d={edgePath}
          fill="none"
          stroke="transparent"
          strokeWidth={22}
          style={{ pointerEvents: "stroke" }}
          className="cursor-pointer"
          onMouseEnter={handleEdgeEnter}
          onMouseLeave={handleEdgeLeave}
        />
      )}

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

      {showRemoveBtn && (
        <EdgeLabelRenderer>
          <div
            onMouseEnter={handleEdgeEnter}
            onMouseLeave={handleEdgeLeave}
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
              className="btn-press flex h-6 w-6 items-center justify-center rounded-full border border-ink/20 bg-card text-ink shadow-[0_4px_12px_rgba(0,0,0,0.16)] hover:border-red-500/40 hover:bg-red-50 hover:text-red-600 dark:bg-panel dark:hover:bg-red-950/60 dark:hover:text-red-300"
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
