"use client";

import type { ComputedState, LayoutDirection, NodeEvaluation, TrailNode } from "@/core/dag/types";
import { useBoardStore } from "@/store/board-store";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import {
  ArrowRight,
  Check,
  Compass,
  Crown,
  Diamond,
  Layers,
  Lock,
  PauseCircle,
  Plus,
  Sparkles,
} from "lucide-react";
import { memo } from "react";

export interface UpcomingTrailPreview {
  id: string;
  title: string;
  state: ComputedState;
}

export interface SkillFlowNodeData extends Record<string, unknown> {
  trailNode: TrailNode;
  evaluation: NodeEvaluation;
  layoutDirection: LayoutDirection;
  upcomingTrails: UpcomingTrailPreview[];
  totalDownstreamCount: number;
  isHovered: boolean;
  isUpcomingTarget: boolean;
  isRecentlyUnlocked: boolean;
  isCycleHighlighted: boolean;
}

export type SkillFlowNode = Node<SkillFlowNodeData, "skillNode">;

const CIRCLE_THEMES: Record<
  ComputedState,
  {
    shell: string;
    activeGlow: string;
    ringStroke: string;
    labelText: string;
    badgeClass: string;
    stateText: string;
    dotClass: string;
  }
> = {
  locked: {
    shell: "bg-[#0B0E15]/95 border-dashed border-[#2C3548] text-[#5D677B]",
    activeGlow: "shadow-[0_0_26px_rgba(148,163,184,0.28)] border-[#64748B]",
    ringStroke: "#3B4559",
    labelText: "text-[#7B869B]",
    badgeClass: "bg-[#171C26] text-[#8590A6] border-[#283142]",
    stateText: "Locked",
    dotClass: "bg-[#475569]",
  },
  available: {
    shell:
      "bg-[#0F1726]/95 border-solid border-[#60A5FA] text-[#E0F2FE] shadow-[0_0_18px_rgba(96,165,250,0.28)]",
    activeGlow: "shadow-[0_0_34px_rgba(125,211,252,0.62)] border-[#BAE6FD]",
    ringStroke: "#60A5FA",
    labelText: "text-[#EFF6FF]",
    badgeClass: "bg-[#3B82F6]/15 text-[#93C5FD] border-[#3B82F6]/40",
    stateText: "Ready",
    dotClass: "bg-[#60A5FA]",
  },
  in_progress: {
    shell:
      "bg-[#19140C]/95 border-solid border-[#F59E0B] text-[#FEF3C7] shadow-[0_0_18px_rgba(245,158,11,0.26)]",
    activeGlow: "shadow-[0_0_34px_rgba(251,191,36,0.58)] border-[#FDE68A]",
    ringStroke: "#F59E0B",
    labelText: "text-[#FEF3C7]",
    badgeClass: "bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/40",
    stateText: "In progress",
    dotClass: "bg-[#F59E0B]",
  },
  completed: {
    shell:
      "bg-[#0B1B16]/95 border-solid border-[#10B981] text-[#6EE7B7] shadow-[0_0_18px_rgba(16,185,129,0.28)]",
    activeGlow: "shadow-[0_0_34px_rgba(52,211,153,0.6)] border-[#A7F3D0]",
    ringStroke: "#10B981",
    labelText: "text-[#D1FAE5]",
    badgeClass: "bg-[#10B981]/15 text-[#6EE7B7] border-[#10B981]/40",
    stateText: "Completed",
    dotClass: "bg-[#10B981]",
  },
  mastered: {
    shell:
      "bg-[#1B170B]/95 border-solid border-[#EAB308] text-[#FEF08A] shadow-[0_0_22px_rgba(234,179,8,0.34)]",
    activeGlow: "shadow-[0_0_36px_rgba(250,204,21,0.68)] border-[#FEF08A]",
    ringStroke: "#EAB308",
    labelText: "text-[#FEF9C3]",
    badgeClass: "bg-[#EAB308]/15 text-[#FDE047] border-[#EAB308]/45",
    stateText: "Mastered",
    dotClass: "bg-[#EAB308]",
  },
};

function getCircleSizePx(type: TrailNode["type"]): number {
  if (type === "root") return 62;
  if (type === "domain") return 54;
  if (type === "milestone") return 54;
  return 46;
}

function SkillNodeCardComponent({ data, selected }: NodeProps<SkillFlowNode>) {
  const {
    trailNode,
    evaluation,
    layoutDirection,
    upcomingTrails,
    totalDownstreamCount,
    isHovered,
    isUpcomingTarget,
    isRecentlyUnlocked,
    isCycleHighlighted,
  } = data;

  const spawnChildNode = useBoardStore((s) => s.spawnChildNode);

  const theme = CIRCLE_THEMES[evaluation.computedState];
  const isHorizontal = layoutDirection === "LR";
  const targetPosition = isHorizontal ? Position.Left : Position.Top;
  const sourcePosition = isHorizontal ? Position.Right : Position.Bottom;

  const isLocked = evaluation.computedState === "locked";
  const isDone =
    evaluation.computedState === "completed" || evaluation.computedState === "mastered";
  const isActiveFocus = selected || isHovered;

  const baseDiameter = getCircleSizePx(trailNode.type);
  const ringRadius = baseDiameter / 2 + 4;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference * (1 - Math.max(0, Math.min(1, evaluation.progressFraction)));

  const scaleClass = selected
    ? "scale-[1.38]"
    : isHovered
      ? "scale-[1.24]"
      : isUpcomingTarget
        ? "scale-[1.09]"
        : "scale-100";

  const gateLabel =
    evaluation.totalPrereqCount > 1
      ? trailNode.unlockMode === "ANY"
        ? "Any 1 prereq"
        : trailNode.unlockMode === "THRESHOLD"
          ? `${evaluation.requiredPrereqCount} of ${evaluation.totalPrereqCount} prereqs`
          : `All ${evaluation.totalPrereqCount} prereqs`
      : null;

  return (
    <div className="group relative flex h-[84px] w-[84px] items-center justify-center select-none">
      {/* Title Floating Above the Circle */}
      <div
        className={`pointer-events-none absolute bottom-full left-1/2 mb-1.5 w-max max-w-[190px] -translate-x-1/2 text-center transition-all duration-300 ${
          selected ? "-translate-y-2.5" : isHovered ? "-translate-y-1.5" : ""
        }`}
      >
        <span
          className={`inline-block rounded-md border px-2 py-0.5 text-[12.5px] leading-tight backdrop-blur-[4px] transition-colors ${
            isActiveFocus
              ? "border-[#93C5FD]/45 bg-[#090D16]/95 font-semibold text-white shadow-[0_4px_16px_rgba(0,0,0,0.75)]"
              : isUpcomingTarget
                ? "border-[#7DD3FC]/35 bg-[#0A101B]/90 font-medium text-[#E0F2FE]"
                : `border-white/[0.06] bg-[#06080E]/82 font-medium ${theme.labelText}`
          }`}
        >
          {trailNode.title}
        </span>
      </div>

      {/* Input Handle on Circle Perimeter */}
      {trailNode.type !== "root" && (
        <Handle
          type="target"
          position={targetPosition}
          id="in"
          className={isActiveFocus ? "!opacity-100" : "!opacity-55 group-hover:!opacity-100"}
        />
      )}

      {/* Enlarging Circular Node Core */}
      <div
        style={{ width: baseDiameter, height: baseDiameter }}
        className={`relative flex items-center justify-center rounded-full border-[2px] transition-all duration-300 ease-out ${
          theme.shell
        } ${scaleClass} ${isActiveFocus ? theme.activeGlow : ""} ${
          isUpcomingTarget && !isActiveFocus ? "!border-[#7DD3FC] ring-2 ring-[#7DD3FC]/35" : ""
        } ${isRecentlyUnlocked ? "animate-node-unlock" : ""} ${
          isCycleHighlighted ? "!border-red-500 ring-4 ring-red-500/45" : ""
        }`}
      >
        {/* Great Sage Orbiting Geometric Reticle when Selected or Hovered */}
        {isActiveFocus && (
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            className="animate-sage-reticle pointer-events-none absolute -inset-3 h-[calc(100%+24px)] w-[calc(100%+24px)]"
          >
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="rgba(224, 242, 254, 0.55)"
              strokeWidth="1"
              strokeDasharray="6 5"
            />
            <polygon
              points="50,3 91,26 91,74 50,97 9,74 9,26"
              fill="none"
              stroke="rgba(147, 197, 253, 0.28)"
              strokeWidth="0.8"
            />
          </svg>
        )}

        {/* Radial Progress Arc around the Circle */}
        {trailNode.metricConfig.kind !== "boolean" && evaluation.progressFraction > 0 && (
          <svg
            aria-hidden="true"
            width={baseDiameter + 12}
            height={baseDiameter + 12}
            className="pointer-events-none absolute -rotate-90"
          >
            <circle
              cx={(baseDiameter + 12) / 2}
              cy={(baseDiameter + 12) / 2}
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="2.2"
            />
            <circle
              cx={(baseDiameter + 12) / 2}
              cy={(baseDiameter + 12) / 2}
              r={ringRadius}
              fill="none"
              stroke={theme.ringStroke}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringDashOffset}
            />
          </svg>
        )}

        {/* Inner Glyph */}
        {isLocked ? (
          <Lock className="h-4 w-4 opacity-80" />
        ) : evaluation.computedState === "mastered" ? (
          <Crown className="h-5 w-5 stroke-[2.2]" />
        ) : isDone ? (
          <Check className="h-5 w-5 stroke-[2.8]" />
        ) : evaluation.computedState === "in_progress" &&
          trailNode.metricConfig.kind !== "boolean" ? (
          <span className="font-mono-tabular text-[11px] font-bold tracking-tight">
            {Math.round(evaluation.progressFraction * 100)}%
          </span>
        ) : trailNode.type === "root" ? (
          <Compass className="h-5 w-5" />
        ) : trailNode.type === "domain" ? (
          <Layers className="h-4 w-4" />
        ) : trailNode.type === "milestone" ? (
          <Diamond className="h-4 w-4" />
        ) : (
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              evaluation.computedState === "in_progress" ? "bg-[#FBBF24]" : "bg-[#93C5FD]"
            } shadow-[0_0_10px_currentColor]`}
          />
        )}
      </div>

      {/* Outgoing Handle + Quick Child Branch (+) Button */}
      <Handle
        type="source"
        position={sourcePosition}
        id="out"
        className={isActiveFocus ? "!opacity-100" : "!opacity-55 group-hover:!opacity-100"}
      />

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          spawnChildNode(trailNode.id);
        }}
        title="Branch child skill (C)"
        className={`absolute z-20 flex h-5 w-5 items-center justify-center rounded-full border border-[#3B4863] bg-[#131824] text-[#93C5FD] opacity-0 shadow-md transition-all hover:scale-115 hover:border-white hover:bg-[#1E273B] hover:text-white group-hover:opacity-100 ${
          selected ? "opacity-100" : ""
        } ${
          isHorizontal
            ? "-right-3 top-1/2 -translate-y-1/2 translate-x-2"
            : "-bottom-3 left-1/2 -translate-x-1/2 translate-y-2"
        }`}
      >
        <Plus className="h-3 w-3" />
      </button>

      {/* Great Sage Hover HUD Popover: Node Details + Upcoming Trails */}
      {isHovered && (
        <div className="animate-hud-pop pointer-events-none absolute left-1/2 top-full z-50 mt-5 w-[272px] rounded-xl border border-[#3B4A68]/80 bg-[#0A0E17]/95 p-3.5 text-left shadow-[0_18px_45px_rgba(0,0,0,0.85)] backdrop-blur-md">
          {/* Top State & Gate Row */}
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${theme.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${theme.dotClass}`} />
              {theme.stateText}
            </span>

            {evaluation.progressLabel ? (
              <span className="font-mono-tabular text-[11px] font-medium text-[#E2E8F0]">
                {evaluation.progressLabel}
              </span>
            ) : gateLabel ? (
              <span className="font-mono-tabular text-[10.5px] text-[#8E96A4]">{gateLabel}</span>
            ) : (
              <span className="text-[10.5px] capitalize text-[#6D7688]">{trailNode.type}</span>
            )}
          </div>

          <h4 className="mt-2 text-[13.5px] font-semibold leading-snug text-white">
            {trailNode.title}
          </h4>

          {trailNode.summary ? (
            <p className="mt-1 text-[12px] leading-relaxed text-[#94A3B8]">{trailNode.summary}</p>
          ) : trailNode.notesMd ? (
            <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#94A3B8]">
              {trailNode.notesMd}
            </p>
          ) : null}

          {evaluation.isPausedWithProgress && (
            <div className="mt-2 flex items-center gap-1.5 rounded-md bg-[#F59E0B]/10 px-2 py-1 text-[11px] text-[#FBBF24]">
              <PauseCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Paused — logged progress is preserved</span>
            </div>
          )}

          {isLocked && evaluation.totalPrereqCount > 0 && (
            <div className="font-mono-tabular mt-2 text-[11px] text-[#7B869B]">
              Prerequisites met: {evaluation.satisfiedPrereqCount} /{" "}
              {evaluation.requiredPrereqCount}
            </div>
          )}

          {/* Upcoming Trails / Next Paths Section */}
          <div className="mt-3 border-t border-[#1E2638] pt-2.5">
            <div className="flex items-center justify-between text-[10.5px] font-medium text-[#7DD3FC]">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3" />
                Upcoming trails
              </span>
              {totalDownstreamCount > 0 && (
                <span className="font-mono-tabular text-[#64748B]">
                  {totalDownstreamCount} downstream
                </span>
              )}
            </div>

            {upcomingTrails.length === 0 ? (
              <p className="mt-1 text-[11.5px] text-[#64748B]">
                Apex milestone — completes this branch.
              </p>
            ) : (
              <ul className="mt-1.5 space-y-1">
                {upcomingTrails.slice(0, 4).map((next) => {
                  const nextDot = CIRCLE_THEMES[next.state].dotClass;
                  return (
                    <li
                      key={next.id}
                      className="flex items-center justify-between gap-2 text-[11.5px] text-[#D8E2F0]"
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                        <ArrowRight className="h-3 w-3 shrink-0 text-[#60A5FA]" />
                        <span className="truncate">{next.title}</span>
                      </span>
                      <span className={`h-2 w-2 shrink-0 rounded-full ${nextDot}`} />
                    </li>
                  );
                })}
                {upcomingTrails.length > 4 && (
                  <li className="font-mono-tabular text-[10.5px] text-[#64748B]">
                    +{upcomingTrails.length - 4} more direct paths
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export const SkillNodeCard = memo(SkillNodeCardComponent);
