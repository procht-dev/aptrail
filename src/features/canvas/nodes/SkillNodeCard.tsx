"use client";

import type { ComputedState, LayoutDirection, NodeEvaluation, TrailNode } from "@/core/dag/types";
import { isSafeHttpUrl } from "@/core/portable/schema";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import {
  CalendarCheck2,
  Check,
  Compass,
  Crown,
  Diamond,
  ExternalLink,
  Layers,
  Lock,
  PauseCircle,
  Plus,
} from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { getDefaultNodeDiameter } from "../node-geometry";
import { getNodeIconComponent } from "./node-icons";

export interface SkillFlowNodeData extends Record<string, unknown> {
  trailNode: TrailNode;
  evaluation: NodeEvaluation;
  layoutDirection: LayoutDirection;
  parentIds: string[];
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
      "bg-panel border-dashed border-muted/65 text-muted shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:border-muted/45 dark:shadow-[0_3px_10px_rgba(0,0,0,0.3)]",
    activeElevation:
      "shadow-[0_10px_24px_rgba(0,0,0,0.14)] border-muted dark:shadow-[0_12px_28px_rgba(0,0,0,0.45)]",
    ringStroke: "var(--ink-muted)",
    labelText: "text-muted",
    badgeClass: "bg-panel text-muted border-muted/30 dark:bg-subtle dark:border-muted/25",
    stateText: "Locked",
    dotClass: "bg-muted",
  },
  available: {
    shell:
      "bg-card border-solid border-ink/70 text-ink shadow-[0_4px_14px_rgba(0,0,0,0.10)] dark:border-contrast/60 dark:shadow-[0_6px_18px_rgba(0,0,0,0.38)]",
    activeElevation:
      "shadow-[0_12px_28px_rgba(0,0,0,0.18)] border-ink dark:shadow-[0_14px_32px_rgba(0,0,0,0.52)]",
    ringStroke: "var(--ink-muted)",
    labelText: "text-ink",
    badgeClass: "bg-subtle text-ink border-ink/20 dark:bg-hover dark:border-ink/18",
    stateText: "Ready",
    dotClass: "bg-ink",
  },
  in_progress: {
    shell:
      "bg-card border-solid border-ink text-ink shadow-[0_5px_16px_rgba(0,0,0,0.12)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.42)]",
    activeElevation:
      "shadow-[0_14px_30px_rgba(0,0,0,0.18)] border-ink dark:shadow-[0_16px_34px_rgba(0,0,0,0.55)]",
    ringStroke: "#D97706",
    labelText: "text-ink",
    badgeClass:
      "bg-[#FEF3C7]/70 text-[#92400E] border-[#D97706]/30 dark:bg-[#D97706]/20 dark:text-[#FCD34D] dark:border-[#D97706]/40",
    stateText: "In progress",
    dotClass: "bg-[#D97706]",
  },
  completed: {
    shell:
      "bg-contrast border-solid border-contrast text-on-contrast shadow-[0_5px_16px_rgba(0,0,0,0.20)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.42)]",
    activeElevation:
      "shadow-[0_14px_30px_rgba(0,0,0,0.28)] border-contrast-hover dark:shadow-[0_16px_34px_rgba(0,0,0,0.56)]",
    ringStroke: "var(--ink-muted)",
    labelText: "text-ink",
    badgeClass: "bg-contrast text-on-contrast border-contrast",
    stateText: "Completed",
    dotClass: "bg-contrast",
  },
  mastered: {
    shell:
      "bg-contrast border-solid border-contrast text-on-contrast ring-2 ring-muted/60 ring-offset-2 ring-offset-canvas shadow-[0_6px_18px_rgba(0,0,0,0.24)] dark:shadow-[0_8px_22px_rgba(0,0,0,0.45)]",
    activeElevation:
      "shadow-[0_14px_32px_rgba(0,0,0,0.30)] ring-ink/45 dark:shadow-[0_16px_36px_rgba(0,0,0,0.58)]",
    ringStroke: "var(--ink-muted)",
    labelText: "text-ink",
    badgeClass: "bg-contrast text-on-contrast border-contrast",
    stateText: "Mastered",
    dotClass: "bg-contrast",
  },
};

function SkillNodeCardComponent({ data, selected }: NodeProps<SkillFlowNode>) {
  const {
    trailNode,
    evaluation,
    layoutDirection,
    parentIds,
    isRecentlyUnlocked,
    isCycleHighlighted,
  } = data;

  const updateNodeFields = useBoardStore((s) => s.updateNodeFields);
  const isEditMode = useUiStore((s) => s.isEditMode);
  const isHovered = useUiStore((s) => s.hoveredNodeId === trailNode.id);
  const isUpcomingTarget = useUiStore((s) => {
    const focusId = s.hoveredNodeId ?? s.selectedNodeId;
    return Boolean(focusId && parentIds.includes(focusId));
  });
  const setHoveredNode = useUiStore((s) => s.setHoveredNode);
  const startPlusDrag = useUiStore((s) => s.startPlusDrag);
  const hoverAngleRef = useRef<number>(Math.PI / 2);
  const plusBtnRef = useRef<HTMLButtonElement>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const [isCursorNear, setIsCursorNear] = useState(false);
  const [isPopupHovered, setIsPopupHovered] = useState(false);
  const [liveImageSize, setLiveImageSize] = useState<number | null>(null);

  useEffect(() => () => resizeCleanupRef.current?.(), []);

  const theme = CIRCLE_THEMES[evaluation.computedState];
  const isHorizontal = layoutDirection === "LR";
  const targetPosition = isHorizontal ? Position.Left : Position.Top;
  const sourcePosition = isHorizontal ? Position.Right : Position.Bottom;

  const isLocked = evaluation.computedState === "locked";
  const isDone =
    evaluation.computedState === "completed" || evaluation.computedState === "mastered";
  const showHoverHud = !isEditMode && (isHovered || isPopupHovered);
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
    ? Math.max(48, Math.min(220, liveImageSize ?? trailNode.imageSize ?? 76))
    : Math.max(36, Math.min(140, trailNode.nodeSize ?? getDefaultNodeDiameter(trailNode.type)));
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
    let latestSize = startSize;

    const onMove = (ev: PointerEvent) => {
      const delta = Math.max(ev.clientX - startX, ev.clientY - startY);
      latestSize = Math.round(Math.max(48, Math.min(220, startSize + delta * 1.4)));
      setLiveImageSize(latestSize);
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cleanup);
      if (resizeCleanupRef.current === cleanup) {
        resizeCleanupRef.current = null;
      }
      setLiveImageSize(null);
    };

    const onUp = () => {
      cleanup();
      if (latestSize !== startSize) {
        updateNodeFields(trailNode.id, { imageSize: latestSize });
      }
    };

    resizeCleanupRef.current?.();
    resizeCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    window.addEventListener("pointercancel", cleanup, { once: true });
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
          className={`inline-block rounded-lg border px-2.5 py-0.5 text-xs leading-tight transition-colors duration-150 ${
            isActiveFocus
              ? "border-ink/25 bg-card/96 font-semibold text-ink shadow-md dark:bg-panel/96"
              : isUpcomingTarget
                ? "border-ink/18 bg-card/95 font-medium text-ink shadow-xs dark:bg-panel/95"
                : `border-ink/10 bg-canvas/95 font-medium shadow-xs ${theme.labelText}`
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
        className="!pointer-events-none !opacity-0"
      />

      {/* Tight hover padding around node so moving cursor slightly around node or into popover keeps HUD open */}
      <div
        aria-hidden="true"
        style={{ width: baseDiameter + 22, height: baseDiameter + 22 }}
        className={`pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${
          isImageNode ? "rounded-2xl" : "rounded-full"
        }`}
      />

      {/* Minimalist Node Core (Circle or Resizable Image) with Architectural Shadow */}
      <div
        style={{ width: baseDiameter, height: baseDiameter }}
        className={`relative flex shrink-0 items-center justify-center border-[1.75px] transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out ${
          isImageNode ? "overflow-hidden rounded-2xl" : "rounded-full"
        } ${theme.shell} ${scaleClass} ${isActiveFocus ? theme.activeElevation : ""} ${
          isEditMode && !isActiveFocus ? "ring-2 ring-ink/22" : ""
        } ${
          isUpcomingTarget && !isActiveFocus ? "!border-ink ring-2 ring-muted/40" : ""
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
              <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-contrast text-on-contrast shadow-sm">
                <Check className="h-3 w-3 stroke-[2.8]" />
              </span>
            )}
            {isEditMode && (
              <button
                type="button"
                onPointerDown={handleResizePointerDown}
                title="Drag to resize image"
                className="nodrag nopan absolute bottom-1 right-1 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-ink/30 bg-card/90 shadow-xs hover:bg-contrast dark:bg-panel/90"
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
                  <span className="absolute -right-0.5 -top-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-contrast text-on-contrast shadow-sm">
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
                  evaluation.computedState === "in_progress" ? "bg-[#D97706]" : "bg-ink"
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
        className="!pointer-events-none !opacity-0"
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
          className="nodrag nopan absolute z-20 flex h-5.5 w-5.5 items-center justify-center rounded-full border border-ink/25 bg-card text-ink shadow-sm transition-[background-color,color,border-color] duration-150 hover:border-contrast hover:bg-contrast hover:text-on-contrast dark:bg-panel"
        >
          <Plus className="h-3 w-3" />
        </button>
      )}

      {/* Minimalist Hoverable HUD Popover: Node Details + Completion Date + Full Reference Image */}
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
          style={{ top: `calc(50% + ${baseDiameter / 2}px)` }}
          className="nodrag nopan pointer-events-auto absolute left-1/2 z-50 -translate-x-1/2 pt-2.5"
        >
          <div className="animate-hud-pop w-[276px] rounded-2xl border border-ink/12 bg-card/96 p-3.5 text-left shadow-[0_16px_40px_rgba(0,0,0,0.16)] backdrop-blur-md dark:bg-panel/96 dark:shadow-[0_18px_46px_rgba(0,0,0,0.55)]">
            {trailNode.imageUrl && !trailNode.showImageAsNode && (
              <div className="mb-2.5 w-full overflow-hidden rounded-xl border border-ink/10 bg-subtle">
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
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${theme.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${theme.dotClass}`} />
                {theme.stateText}
              </span>

              {evaluation.progressLabel ? (
                <span className="font-mono-tabular text-[11px] font-medium text-ink">
                  {evaluation.progressLabel}
                </span>
              ) : gateLabel ? (
                <span className="font-mono-tabular text-[11px] text-muted">{gateLabel}</span>
              ) : trailNode.customLabel?.trim() ? (
                <span className="truncate text-[11px] font-medium text-muted">
                  {trailNode.customLabel.trim()}
                </span>
              ) : null}
            </div>

            <h4 className="mt-2 text-sm font-semibold leading-snug text-ink">{trailNode.title}</h4>

            {(evaluation.progressLabel || gateLabel) && trailNode.customLabel?.trim() && (
              <div className="mt-1 text-[11px] font-medium text-muted">
                {trailNode.customLabel.trim()}
              </div>
            )}

            {completedDateLabel && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-panel px-2 py-0.5 text-[11px] font-medium text-ink dark:bg-subtle">
                <CalendarCheck2 className="h-3 w-3 text-muted" />
                <span>
                  {evaluation.computedState === "mastered" ? "Mastered" : "Completed"}{" "}
                  {completedDateLabel}
                </span>
              </div>
            )}

            {trailNode.summary && (
              <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-body">
                {trailNode.summary}
              </p>
            )}
            {trailNode.notesMd && (
              <p className="mt-1.5 max-h-36 overflow-y-auto whitespace-pre-line break-words text-xs leading-relaxed text-body">
                {trailNode.notesMd}
              </p>
            )}

            {trailNode.resources.filter((r) => isSafeHttpUrl(r.url)).length > 0 && (
              <div className="mt-2.5 space-y-1 border-t border-hairline pt-2">
                {trailNode.resources
                  .filter((r) => isSafeHttpUrl(r.url))
                  .map((res) => (
                    <a
                      key={res.id}
                      href={res.url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1.5 truncate rounded-md px-1.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-hover hover:underline"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0 text-muted" />
                      <span className="truncate">{res.title}</span>
                    </a>
                  ))}
              </div>
            )}

            {evaluation.isPausedWithProgress && (
              <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-[#FEF3C7]/70 px-2 py-1 text-[11px] text-[#92400E] dark:bg-[#D97706]/20 dark:text-[#FCD34D]">
                <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Paused — logged progress is preserved</span>
              </div>
            )}

            {isLocked && evaluation.totalPrereqCount > 0 && (
              <div className="font-mono-tabular mt-2 text-[11px] text-muted">
                Prerequisites met: {evaluation.satisfiedPrereqCount} /{" "}
                {evaluation.requiredPrereqCount}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export const SkillNodeCard = memo(SkillNodeCardComponent);
