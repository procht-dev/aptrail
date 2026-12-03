"use client";

import type { ComputedState, LayoutDirection, NodeEvaluation, TrailNode } from "@/core/dag/types";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import {
  ArrowRight,
  CalendarCheck2,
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
import { memo, useMemo, useRef, useState } from "react";
import { getNodeIconComponent } from "./node-icons";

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
    activeElevation: string;
    ringStroke: string;
    labelText: string;
    badgeClass: string;
    stateText: string;
    dotClass: string;
  }
> = {
  locked: {
    shell:
      "bg-[#EEEEEE] border-dashed border-[#929AAB]/75 text-[#929AAB] shadow-[0_2px_8px_rgba(57,62,70,0.06)] dark:bg-[#2B2F36] dark:border-[#929AAB]/45 dark:shadow-[0_3px_10px_rgba(0,0,0,0.3)]",
    activeElevation:
      "shadow-[0_10px_24px_rgba(57,62,70,0.12),0_2px_6px_rgba(57,62,70,0.06)] border-[#929AAB] dark:shadow-[0_12px_28px_rgba(0,0,0,0.45)]",
    ringStroke: "#929AAB",
    labelText: "text-[#929AAB]",
    badgeClass:
      "bg-[#EEEEEE] text-[#929AAB] border-[#929AAB]/30 dark:bg-[#22252A] dark:border-[#929AAB]/25",
    stateText: "Locked",
    dotClass: "bg-[#929AAB]",
  },
  available: {
    shell:
      "bg-white border-solid border-[#393E46]/70 text-[#393E46] shadow-[0_4px_14px_rgba(57,62,70,0.10),0_1px_3px_rgba(57,62,70,0.06)] dark:bg-[#323740] dark:border-[#EEEEEE]/60 dark:text-[#F7F7F7] dark:shadow-[0_6px_18px_rgba(0,0,0,0.38),0_1px_4px_rgba(0,0,0,0.28)]",
    activeElevation:
      "shadow-[0_12px_28px_rgba(57,62,70,0.18),0_3px_8px_rgba(57,62,70,0.08)] border-[#393E46] dark:border-[#F7F7F7] dark:shadow-[0_14px_32px_rgba(0,0,0,0.52)]",
    ringStroke: "#929AAB",
    labelText: "text-[#393E46] dark:text-[#F7F7F7]",
    badgeClass:
      "bg-[#F7F7F7] text-[#393E46] border-[#393E46]/20 dark:bg-[#393E46] dark:text-[#F7F7F7] dark:border-[#F7F7F7]/18",
    stateText: "Ready",
    dotClass: "bg-[#393E46] dark:bg-[#F7F7F7]",
  },
  in_progress: {
    shell:
      "bg-white border-solid border-[#393E46] text-[#393E46] shadow-[0_5px_16px_rgba(57,62,70,0.12),0_1px_3px_rgba(57,62,70,0.07)] dark:bg-[#323740] dark:border-[#F7F7F7] dark:text-[#F7F7F7] dark:shadow-[0_6px_20px_rgba(0,0,0,0.42)]",
    activeElevation:
      "shadow-[0_14px_30px_rgba(57,62,70,0.18),0_3px_8px_rgba(57,62,70,0.08)] border-[#393E46] dark:border-[#F7F7F7] dark:shadow-[0_16px_34px_rgba(0,0,0,0.55)]",
    ringStroke: "#D97706",
    labelText: "text-[#393E46] dark:text-[#F7F7F7]",
    badgeClass:
      "bg-[#FEF3C7]/70 text-[#92400E] border-[#D97706]/30 dark:bg-[#D97706]/20 dark:text-[#FCD34D] dark:border-[#D97706]/40",
    stateText: "In progress",
    dotClass: "bg-[#D97706]",
  },
  completed: {
    shell:
      "bg-[#393E46] border-solid border-[#393E46] text-[#F7F7F7] shadow-[0_5px_16px_rgba(57,62,70,0.20),0_2px_4px_rgba(57,62,70,0.10)] dark:bg-[#EEEEEE] dark:border-[#EEEEEE] dark:text-[#22252A] dark:shadow-[0_6px_20px_rgba(0,0,0,0.42)]",
    activeElevation:
      "shadow-[0_14px_30px_rgba(57,62,70,0.28),0_3px_8px_rgba(57,62,70,0.14)] border-[#2B2F36] dark:border-white dark:shadow-[0_16px_34px_rgba(0,0,0,0.56)]",
    ringStroke: "#929AAB",
    labelText: "text-[#393E46] dark:text-[#F7F7F7]",
    badgeClass:
      "bg-[#393E46] text-[#F7F7F7] border-[#393E46] dark:bg-[#EEEEEE] dark:text-[#22252A] dark:border-[#EEEEEE]",
    stateText: "Completed",
    dotClass: "bg-[#393E46] dark:bg-[#EEEEEE]",
  },
  mastered: {
    shell:
      "bg-[#393E46] border-solid border-[#393E46] text-[#F7F7F7] ring-2 ring-[#929AAB]/60 ring-offset-2 ring-offset-[#F7F7F7] shadow-[0_6px_18px_rgba(57,62,70,0.24),0_2px_5px_rgba(57,62,70,0.12)] dark:bg-[#EEEEEE] dark:border-[#EEEEEE] dark:text-[#22252A] dark:ring-offset-[#22252A] dark:shadow-[0_8px_22px_rgba(0,0,0,0.45)]",
    activeElevation:
      "shadow-[0_14px_32px_rgba(57,62,70,0.30),0_3px_8px_rgba(57,62,70,0.15)] ring-[#393E46]/45 dark:ring-[#F7F7F7]/50 dark:shadow-[0_16px_36px_rgba(0,0,0,0.58)]",
    ringStroke: "#929AAB",
    labelText: "text-[#393E46] dark:text-[#F7F7F7]",
    badgeClass:
      "bg-[#393E46] text-[#F7F7F7] border-[#393E46] dark:bg-[#EEEEEE] dark:text-[#22252A] dark:border-[#EEEEEE]",
    stateText: "Mastered",
    dotClass: "bg-[#393E46] dark:bg-[#EEEEEE]",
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

  const updateNodeFields = useBoardStore((s) => s.updateNodeFields);
  const isEditMode = useUiStore((s) => s.isEditMode);
  const setHoveredNode = useUiStore((s) => s.setHoveredNode);
  const startPlusDrag = useUiStore((s) => s.startPlusDrag);
  const hoverAngleRef = useRef<number>(Math.PI / 2);
  const plusBtnRef = useRef<HTMLButtonElement>(null);
  const [isCursorNear, setIsCursorNear] = useState(false);
  const [isPopupHovered, setIsPopupHovered] = useState(false);

  const theme = CIRCLE_THEMES[evaluation.computedState];
  const isHorizontal = layoutDirection === "LR";
  const targetPosition = isHorizontal ? Position.Left : Position.Top;
  const sourcePosition = isHorizontal ? Position.Right : Position.Bottom;

  const isLocked = evaluation.computedState === "locked";
  const isDone =
    evaluation.computedState === "completed" || evaluation.computedState === "mastered";
  const showHoverHud = isHovered || isPopupHovered;
  const isActiveFocus = selected || showHoverHud;
  const completedDateLabel = useMemo(() => {
    if (!isDone || !trailNode.completedAt) return null;
    const d = new Date(trailNode.completedAt);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }, [isDone, trailNode.completedAt]);

  const isImageNode = Boolean(trailNode.imageUrl && trailNode.showImageAsNode);
  const CustomIcon = getNodeIconComponent(trailNode.iconName);
  const baseDiameter = isImageNode
    ? Math.max(48, Math.min(220, trailNode.imageSize ?? 76))
    : Math.max(36, Math.min(140, trailNode.nodeSize ?? getCircleSizePx(trailNode.type)));
  const ringRadius = baseDiameter / 2 + 4;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference * (1 - Math.max(0, Math.min(1, evaluation.progressFraction)));

  const scaleClass = selected
    ? "scale-[1.24] -translate-y-0.5"
    : isHovered
      ? "scale-[1.14] -translate-y-0.5"
      : isUpcomingTarget
        ? "scale-[1.06]"
        : "scale-100";

  const gateLabel =
    evaluation.totalPrereqCount > 1
      ? trailNode.unlockMode === "ANY"
        ? "Any 1 prereq"
        : trailNode.unlockMode === "THRESHOLD"
          ? `${evaluation.requiredPrereqCount} of ${evaluation.totalPrereqCount} prereqs`
          : `All ${evaluation.totalPrereqCount} prereqs`
      : null;

  const orbitRadius = baseDiameter / 2 + 14;

  const computePlusOffset = (angle: number): { ox: number; oy: number } => {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    if (isImageNode) {
      const edgeDist = baseDiameter / 2 + 14;
      const denom = Math.max(Math.abs(cos), Math.abs(sin), 0.001);
      return {
        ox: (cos / denom) * edgeDist,
        oy: (sin / denom) * edgeDist,
      };
    }
    return {
      ox: cos * orbitRadius,
      oy: sin * orbitRadius,
    };
  };

  const handleNodeMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isEditMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    if (Math.hypot(dx, dy) > 4) {
      const nextAngle = Math.atan2(dy, dx);
      hoverAngleRef.current = nextAngle;
      if (plusBtnRef.current) {
        const { ox, oy } = computePlusOffset(nextAngle);
        plusBtnRef.current.style.transform = `translate(calc(-50% + ${ox.toFixed(1)}px), calc(-50% + ${oy.toFixed(1)}px))`;
      }
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startSize = baseDiameter;

    const onMove = (ev: PointerEvent) => {
      const delta = Math.max(ev.clientX - startX, ev.clientY - startY);
      const nextSize = Math.round(Math.max(48, Math.min(220, startSize + delta * 1.4)));
      updateNodeFields(trailNode.id, { imageSize: nextSize });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  };

  const initialPlusOffset = computePlusOffset(hoverAngleRef.current);

  return (
    <div
      onMouseEnter={() => setIsCursorNear(true)}
      onMouseLeave={() => setIsCursorNear(false)}
      onMouseMove={handleNodeMouseMove}
      className="group relative flex h-[56px] w-[56px] items-center justify-center overflow-visible select-none"
    >
      {/* Title Floating Above the Circle */}
      <div
        className={`pointer-events-none absolute bottom-full left-1/2 mb-2 w-max max-w-[190px] -translate-x-1/2 text-center transition-all duration-200 ease-out ${
          selected ? "-translate-y-2" : isHovered ? "-translate-y-1.5" : ""
        }`}
      >
        <span
          className={`inline-block rounded-lg border px-2.5 py-0.5 text-[12px] leading-tight transition-colors duration-150 ${
            isActiveFocus
              ? "border-[#393E46]/25 bg-white/96 font-semibold text-[#393E46] shadow-[0_4px_14px_rgba(57,62,70,0.12)] dark:border-[#F7F7F7]/20 dark:bg-[#2B2F36]/96 dark:text-[#F7F7F7] dark:shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
              : isUpcomingTarget
                ? "border-[#393E46]/18 bg-white/95 font-medium text-[#393E46] shadow-[0_2px_8px_rgba(57,62,70,0.08)] dark:border-[#F7F7F7]/15 dark:bg-[#2B2F36]/95 dark:text-[#F7F7F7]"
                : `border-[#393E46]/10 bg-[#F7F7F7]/95 font-medium shadow-[0_1px_4px_rgba(57,62,70,0.05)] dark:border-[#F7F7F7]/10 dark:bg-[#22252A]/95 ${theme.labelText}`
          }`}
        >
          {trailNode.title}
        </span>
      </div>

      {/* Input Handle on Circle Perimeter (always mounted so React Flow edges never fail) */}
      <Handle
        type="target"
        position={targetPosition}
        id="in"
        className={
          isEditMode
            ? isActiveFocus
              ? "!opacity-100"
              : "!opacity-60 group-hover:!opacity-100"
            : "!opacity-0"
        }
      />

      {/* Minimalist Node Core (Circle or Resizable Image) with Architectural Shadow */}
      <div
        style={{ width: baseDiameter, height: baseDiameter }}
        className={`relative flex shrink-0 items-center justify-center border-[1.75px] transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out ${
          isImageNode ? "overflow-hidden rounded-2xl" : "rounded-full"
        } ${theme.shell} ${scaleClass} ${isActiveFocus ? theme.activeElevation : ""} ${
          isEditMode && !isActiveFocus
            ? "ring-2 ring-[#393E46]/22 dark:ring-[#F7F7F7]/24"
            : ""
        } ${
          isUpcomingTarget && !isActiveFocus ? "!border-[#393E46] ring-2 ring-[#929AAB]/40" : ""
        } ${isRecentlyUnlocked ? "animate-node-unlock" : ""} ${
          isCycleHighlighted ? "!border-red-500 ring-4 ring-red-500/25" : ""
        }`}
      >
        {isImageNode && trailNode.imageUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={trailNode.imageUrl}
              alt={trailNode.title}
              draggable={false}
              className={`h-full w-full object-cover ${isLocked ? "opacity-45 grayscale" : ""}`}
            />
            {isDone && (
              <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#393E46] text-[#F7F7F7] shadow-sm dark:bg-[#EEEEEE] dark:text-[#22252A]">
                <Check className="h-3 w-3 stroke-[2.8]" />
              </span>
            )}
            {isEditMode && (
              <button
                type="button"
                onPointerDown={handleResizePointerDown}
                title="Drag to resize image"
                className="nodrag nopan absolute bottom-1 right-1 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-[#393E46]/30 bg-white/90 shadow-xs hover:bg-[#393E46] dark:border-[#F7F7F7]/30 dark:bg-[#2B2F36]/90 dark:hover:bg-[#EEEEEE]"
              />
            )}
          </>
        ) : (
          <>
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
                  stroke="rgba(146, 154, 171, 0.22)"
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
                  style={{ transition: "stroke-dashoffset 280ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                />
              </svg>
            )}

            {/* Inner Glyph or Circular Padded Custom Icon Image */}
            {trailNode.iconImageUrl ? (
              <div className="relative h-full w-full p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={trailNode.iconImageUrl}
                  alt={trailNode.title}
                  draggable={false}
                  className={`h-full w-full rounded-full object-cover ${
                    isLocked ? "opacity-45 grayscale" : ""
                  }`}
                />
                {isDone && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#393E46] text-[#F7F7F7] shadow-sm dark:bg-[#EEEEEE] dark:text-[#22252A]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
            ) : isLocked ? (
              <Lock className="h-4 w-4 opacity-85" />
            ) : evaluation.computedState === "mastered" ? (
              <Crown className="h-5 w-5 stroke-[2.1]" />
            ) : isDone ? (
              <Check className="h-5 w-5 stroke-[2.6]" />
            ) : evaluation.computedState === "in_progress" &&
              trailNode.metricConfig.kind !== "boolean" ? (
              <span className="font-mono-tabular text-[11px] font-semibold tracking-tight">
                {Math.round(evaluation.progressFraction * 100)}%
              </span>
            ) : CustomIcon ? (
              <CustomIcon className="h-4.5 w-4.5 stroke-[1.9]" />
            ) : trailNode.type === "root" ? (
              <Compass className="h-5 w-5 stroke-[1.9]" />
            ) : trailNode.type === "domain" ? (
              <Layers className="h-4 w-4 stroke-[1.9]" />
            ) : trailNode.type === "milestone" ? (
              <Diamond className="h-4 w-4 stroke-[1.9]" />
            ) : (
              <span
                className={`h-2 w-2 rounded-full ${
                  evaluation.computedState === "in_progress"
                    ? "bg-[#D97706]"
                    : "bg-[#393E46] dark:bg-[#F7F7F7]"
                }`}
              />
            )}
          </>
        )}
      </div>

      {/* Outgoing Handle + Quick Child Branch (+) Button (Edit mode only) */}
      <Handle
        type="source"
        position={sourcePosition}
        id="out"
        className={
          isEditMode
            ? isActiveFocus
              ? "!opacity-100"
              : "!opacity-60 group-hover:!opacity-100"
            : "!opacity-0"
        }
      />

      {isEditMode && isCursorNear && (
        <button
          ref={plusBtnRef}
          type="button"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            startPlusDrag({
              sourceNodeId: trailNode.id,
              angleRad: hoverAngleRef.current,
              startClientX: e.clientX,
              startClientY: e.clientY,
            });
          }}
          title="Click to branch child skill, or hold & drag to connect to another node"
          style={{
            left: "50%",
            top: "50%",
            transform: `translate(calc(-50% + ${initialPlusOffset.ox.toFixed(1)}px), calc(-50% + ${initialPlusOffset.oy.toFixed(1)}px))`,
          }}
          className="nodrag nopan absolute z-20 flex h-5.5 w-5.5 items-center justify-center rounded-full border border-[#393E46]/25 bg-white text-[#393E46] shadow-[0_3px_10px_rgba(57,62,70,0.18)] transition-[background-color,color,border-color] duration-150 hover:border-[#393E46] hover:bg-[#393E46] hover:text-[#F7F7F7] dark:border-[#F7F7F7]/25 dark:bg-[#2B2F36] dark:text-[#F7F7F7] dark:hover:border-[#EEEEEE] dark:hover:bg-[#EEEEEE] dark:hover:text-[#22252A]"
        >
          <Plus className="h-3 w-3" />
        </button>
      )}

      {/* Minimalist Hoverable HUD Popover: Node Details + Completion Date + Full Reference Image + Upcoming Trails */}
      {showHoverHud && (
        <div
          onMouseEnter={() => {
            setIsPopupHovered(true);
            setHoveredNode(trailNode.id);
          }}
          onMouseLeave={() => {
            setIsPopupHovered(false);
            setHoveredNode(null);
          }}
          className="nodrag nopan pointer-events-auto absolute left-1/2 top-full z-50 pt-3 -translate-x-1/2"
        >
          <div className="animate-hud-pop relative left-1/2 w-[276px] rounded-2xl border border-[#393E46]/12 bg-white/96 p-3.5 text-left shadow-[0_16px_40px_rgba(57,62,70,0.14),0_2px_8px_rgba(57,62,70,0.06)] backdrop-blur-md dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36]/96 dark:shadow-[0_18px_46px_rgba(0,0,0,0.55)]">
            {trailNode.imageUrl && !trailNode.showImageAsNode && (
              <div className="mb-2.5 w-full overflow-hidden rounded-xl border border-[#393E46]/10 bg-[#F7F7F7] dark:border-[#F7F7F7]/10 dark:bg-[#22252A]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={trailNode.imageUrl}
                  alt={trailNode.title}
                  className="block h-auto w-full object-contain"
                />
              </div>
            )}

            {/* Top State & Gate Row */}
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${theme.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${theme.dotClass}`} />
                {theme.stateText}
              </span>

              {evaluation.progressLabel ? (
                <span className="font-mono-tabular text-[11px] font-medium text-[#393E46] dark:text-[#F7F7F7]">
                  {evaluation.progressLabel}
                </span>
              ) : gateLabel ? (
                <span className="font-mono-tabular text-[10.5px] text-[#929AAB]">{gateLabel}</span>
              ) : (
                <span className="text-[10.5px] capitalize text-[#929AAB]">{trailNode.type}</span>
              )}
            </div>

            <h4 className="mt-2 text-[13.5px] font-semibold leading-snug text-[#393E46] dark:text-[#F7F7F7]">
              {trailNode.title}
            </h4>

            {completedDateLabel && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-[#EEEEEE] px-2 py-0.5 text-[11px] font-medium text-[#393E46] dark:bg-[#22252A] dark:text-[#EEEEEE]">
                <CalendarCheck2 className="h-3 w-3 text-[#929AAB]" />
                <span>
                  {evaluation.computedState === "mastered" ? "Mastered" : "Completed"}{" "}
                  {completedDateLabel}
                </span>
              </div>
            )}

            {trailNode.summary ? (
              <p className="mt-1 text-[12px] leading-relaxed text-[#646B77] dark:text-[#C5CBD6]">
                {trailNode.summary}
              </p>
            ) : trailNode.notesMd ? (
              <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#646B77] dark:text-[#C5CBD6]">
                {trailNode.notesMd}
              </p>
            ) : null}

            {evaluation.isPausedWithProgress && (
              <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-[#FEF3C7]/70 px-2 py-1 text-[11px] text-[#92400E] dark:bg-[#D97706]/20 dark:text-[#FCD34D]">
                <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Paused — logged progress is preserved</span>
              </div>
            )}

            {isLocked && evaluation.totalPrereqCount > 0 && (
              <div className="font-mono-tabular mt-2 text-[11px] text-[#929AAB]">
                Prerequisites met: {evaluation.satisfiedPrereqCount} /{" "}
                {evaluation.requiredPrereqCount}
              </div>
            )}

            {/* Upcoming Trails / Next Paths Section */}
            <div className="mt-3 border-t border-[#EEEEEE] pt-2.5 dark:border-[#393E46]">
              <div className="flex items-center justify-between text-[10.5px] font-medium text-[#393E46] dark:text-[#F7F7F7]">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-[#929AAB]" />
                  Upcoming paths
                </span>
                {totalDownstreamCount > 0 && (
                  <span className="font-mono-tabular text-[#929AAB]">
                    {totalDownstreamCount} downstream
                  </span>
                )}
              </div>

              {upcomingTrails.length === 0 ? (
                <p className="mt-1 text-[11.5px] text-[#929AAB]">
                  Apex milestone — completes this branch.
                </p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {upcomingTrails.slice(0, 4).map((next) => {
                    const nextDot = CIRCLE_THEMES[next.state].dotClass;
                    return (
                      <li
                        key={next.id}
                        className="flex items-center justify-between gap-2 text-[11.5px] text-[#393E46] dark:text-[#EEEEEE]"
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                          <ArrowRight className="h-3 w-3 shrink-0 text-[#929AAB]" />
                          <span className="truncate">{next.title}</span>
                        </span>
                        <span className={`h-2 w-2 shrink-0 rounded-full ${nextDot}`} />
                      </li>
                    );
                  })}
                  {upcomingTrails.length > 4 && (
                    <li className="font-mono-tabular text-[10.5px] text-[#929AAB]">
                      +{upcomingTrails.length - 4} more direct paths
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const SkillNodeCard = memo(SkillNodeCardComponent);
