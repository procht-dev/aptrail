"use client";

import type { ComputedState, EdgeKind, UnlockMode } from "@/core/dag/types";
import { useBoardStore } from "@/store/board-store";
import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
} from "@xyflow/react";
import { X } from "lucide-react";
import { memo } from "react";

export interface PrerequisiteEdgeData extends Record<string, unknown> {
  edgeKind: EdgeKind;
  sourceState: ComputedState;
  targetUnlockMode: UnlockMode;
  isIlluminated: boolean;
  isUpcomingHighlight: boolean;
  isPulsing: boolean;
}

export type PrerequisiteFlowEdge = Edge<PrerequisiteEdgeData, "prerequisiteEdge">;

function PrerequisiteEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps<PrerequisiteFlowEdge>) {
  const deleteEdge = useBoardStore((s) => s.deleteEdge);

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.24,
  });

  const isSynergy = data?.edgeKind === "synergy";
  const isMasteredSource = data?.sourceState === "mastered";
  const isIlluminated = Boolean(data?.isIlluminated) && !isSynergy;
  const isUpcomingHighlight = Boolean(data?.isUpcomingHighlight);
  const isOptionalGate = data?.targetUnlockMode === "ANY" || data?.targetUnlockMode === "THRESHOLD";

  const baseColor = isUpcomingHighlight
    ? "#93C5FD"
    : isSynergy
      ? "#3B475E"
      : isIlluminated
        ? isMasteredSource
          ? "#EAB308"
          : "#10B981"
        : selected
          ? "#60A5FA"
          : "rgba(148, 163, 184, 0.28)";

  const strokeDasharray = isSynergy
    ? "3 5"
    : !isIlluminated && !isUpcomingHighlight && isOptionalGate
      ? "5 5"
      : undefined;

  return (
    <>
      {/* Luminous Halo for Completed or Hovered Upcoming Trails */}
      {(isIlluminated || isUpcomingHighlight) && (
        <path
          d={edgePath}
          fill="none"
          stroke={isUpcomingHighlight ? "#7DD3FC" : isMasteredSource ? "#EAB308" : "#10B981"}
          strokeOpacity={isUpcomingHighlight ? 0.32 : 0.18}
          strokeWidth={isUpcomingHighlight ? 7 : 5.5}
          strokeLinecap="round"
        />
      )}

      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: baseColor,
          strokeWidth: isUpcomingHighlight ? 2.5 : isIlluminated ? 2.1 : selected ? 2 : 1.4,
          strokeDasharray,
          transition: "stroke 220ms ease, stroke-width 200ms ease",
        }}
      />

      {/* Signature Unlock or Upcoming Path Energy Pulse */}
      {(data?.isPulsing || isUpcomingHighlight) && (
        <path
          d={edgePath}
          fill="none"
          stroke={isUpcomingHighlight ? "#E0F2FE" : "#6EE7B7"}
          strokeWidth={2.8}
          strokeLinecap="round"
          className="animate-wire-pulse pointer-events-none"
        />
      )}

      {selected && (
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
              title="Remove prerequisite connection"
              className="flex items-center gap-1 rounded-full border border-[#3B4863] bg-[#121722] px-2.5 py-0.5 text-[11px] text-[#ECEFF4] shadow-lg hover:border-red-500/70 hover:bg-red-950/70 hover:text-red-200"
            >
              <X className="h-3 w-3" />
              Unwire
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const PrerequisiteEdge = memo(PrerequisiteEdgeComponent);
