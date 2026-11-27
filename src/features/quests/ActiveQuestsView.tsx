"use client";

import { type QuestItem, getActiveQuests } from "@/core/dag/graph-queries";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Crown,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";

function QuestCard({ item }: { item: QuestItem }) {
  const { node, evaluation, breadcrumb, leverage } = item;
  const toggleNodeCompletion = useBoardStore((s) => s.toggleNodeCompletion);
  const setNodeManualStatus = useBoardStore((s) => s.setNodeManualStatus);
  const incrementNumericMetric = useBoardStore((s) => s.incrementNumericMetric);
  const toggleChecklistItem = useBoardStore((s) => s.toggleChecklistItem);

  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const selectNode = useUiStore((s) => s.selectNode);
  const requestLocateOnCanvas = useUiStore((s) => s.requestLocateOnCanvas);

  const isSelected = selectedNodeId === node.id;
  const isDone =
    evaluation.computedState === "completed" || evaluation.computedState === "mastered";
  const isInProgress = evaluation.computedState === "in_progress";

  return (
    <div
      onClick={() => selectNode(node.id, { openInspector: true })}
      className={`group cursor-pointer rounded-xl border p-4 transition-colors ${
        isSelected
          ? "border-[#3B82F6] bg-[#181D27]"
          : isInProgress
            ? "border-[#F59E0B]/45 bg-[#14161D] hover:border-[#F59E0B]/75"
            : isDone
              ? "border-[#222836] bg-[#11141B]/80 hover:border-[#2E3648]"
              : "border-[#242A38] bg-[#13161C] hover:border-[#3B82F6]/65"
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Primary Check Action (44px touch-friendly target area via padding) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleNodeCompletion(node.id);
          }}
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
            evaluation.computedState === "mastered"
              ? "border-[#EAB308] bg-[#EAB308] text-[#0B0D10]"
              : isDone
                ? "border-[#10B981] bg-[#10B981] text-[#0B0D10]"
                : isInProgress
                  ? "border-[#F59E0B] bg-[#F59E0B]/15 text-[#FBBF24] hover:bg-[#F59E0B]/30"
                  : "border-[#3B82F6]/80 bg-[#0F131B] text-transparent hover:text-[#60A5FA]"
          }`}
          title={isDone ? "Reopen milestone" : "Mark completed"}
        >
          {evaluation.computedState === "mastered" ? (
            <Crown className="h-3.5 w-3.5" />
          ) : (
            <Check className="h-3.5 w-3.5 stroke-[2.6]" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          {/* Upstream Domain Breadcrumb & Leverage Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {breadcrumb.length > 0 ? (
              <span className="truncate text-[11.5px] text-[#7D8697]">
                {breadcrumb.join(" › ")}
              </span>
            ) : (
              <span className="text-[11.5px] text-[#7D8697]">Root milestone</span>
            )}

            <div className="flex items-center gap-1.5">
              {!isDone && leverage.directUnlockCount > 0 && (
                <span className="font-mono-tabular inline-flex items-center gap-1 rounded-full border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-2 py-0.5 text-[11px] text-[#60A5FA]">
                  <Sparkles className="h-2.5 w-2.5" />
                  Unlocks {leverage.directUnlockCount}{" "}
                  {leverage.directUnlockCount === 1 ? "skill" : "skills"}
                </span>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  requestLocateOnCanvas(node.id);
                }}
                title="Locate on Skill Trail canvas"
                className="inline-flex items-center gap-1 rounded-md border border-transparent px-1.5 py-0.5 text-[11.5px] text-[#7D8697] transition-colors hover:border-[#2C3446] hover:bg-[#1B202C] hover:text-[#ECEFF4]"
              >
                <Compass className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Locate</span>
              </button>
            </div>
          </div>

          <h3
            className={`mt-0.5 text-[15px] font-medium leading-snug ${
              isDone ? "text-[#9BA4B5] line-through" : "text-[#ECEFF4]"
            }`}
          >
            {node.title}
          </h3>

          {node.summary && !isDone && (
            <p className="mt-1 text-[13px] leading-relaxed text-[#8E96A4]">{node.summary}</p>
          )}

          {/* Inline Numeric Counter Controls */}
          {!isDone && node.metricConfig.kind === "numeric" && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#222836] bg-[#0E1117] px-3 py-2"
            >
              <div className="min-w-[140px] flex-1">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#8E96A4]">Progress</span>
                  <span className="font-mono-tabular font-medium text-[#ECEFF4]">
                    {evaluation.progressLabel}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1B202B]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isInProgress ? "bg-[#F59E0B]" : "bg-[#3B82F6]"
                    }`}
                    style={{ width: `${Math.round(evaluation.progressFraction * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => incrementNumericMetric(node.id, -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-[#2A3142] bg-[#161A23] text-[#C8D0DF] hover:border-[#3E485F] hover:bg-[#1E2430]"
                  title="Decrement by 1"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => incrementNumericMetric(node.id, 1)}
                  className="font-mono-tabular flex h-8 items-center gap-1 rounded-md border border-[#3B82F6]/45 bg-[#3B82F6]/15 px-2.5 text-[12px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/25"
                >
                  <Plus className="h-3.5 w-3.5" />1
                </button>
              </div>
            </div>
          )}

          {/* Inline Sub-Milestone Checklist */}
          {!isDone &&
            node.metricConfig.kind === "checklist" &&
            node.metricConfig.items.length > 0 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-3 space-y-1.5 rounded-lg border border-[#222836] bg-[#0E1117] p-2.5"
              >
                {node.metricConfig.items.map((sub) => (
                  <label
                    key={sub.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded px-1.5 py-1 text-[12.5px] hover:bg-[#161A23]"
                  >
                    <input
                      type="checkbox"
                      checked={sub.completed}
                      onChange={() => toggleChecklistItem(node.id, sub.id)}
                      className="h-4 w-4 rounded border-[#333B4E] bg-[#13161C] accent-[#10B981]"
                    />
                    <span
                      className={sub.completed ? "text-[#6D7688] line-through" : "text-[#D8DEE9]"}
                    >
                      {sub.label}
                    </span>
                  </label>
                ))}
              </div>
            )}

          {/* Quick Status Action Row for Simple Boolean Ready Quests */}
          {!isDone && node.metricConfig.kind === "boolean" && !isInProgress && (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setNodeManualStatus(node.id, "in_progress");
                }}
                className="rounded-md border border-[#2B3244] bg-[#181C26] px-2.5 py-1 text-[11.5px] text-[#C8D0DF] hover:border-[#F59E0B]/60 hover:text-[#FBBF24]"
              >
                Focus now
              </button>
            </div>
          )}

          {isDone && (
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setNodeManualStatus(node.id, "idle");
                }}
                className="inline-flex items-center gap-1 text-[11.5px] text-[#7D8697] hover:text-[#ECEFF4]"
              >
                <RotateCcw className="h-3 w-3" />
                Reopen
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ActiveQuestsView() {
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const nodes = useBoardStore((s) => s.nodes);
  const edges = useBoardStore((s) => s.edges);
  const evaluation = useBoardStore((s) => s.evaluation);
  const setActiveView = useUiStore((s) => s.setActiveView);

  const [showCompleted, setShowCompleted] = useState(false);

  const breakdown = useMemo(
    () => getActiveQuests(nodes, edges, evaluation.evaluations),
    [nodes, edges, evaluation.evaluations],
  );

  const lockedCount = Math.max(
    0,
    evaluation.totalActiveCount -
      evaluation.completedCount -
      breakdown.inProgress.length -
      breakdown.available.length,
  );

  return (
    <div className="h-full flex-1 overflow-y-auto bg-[#0B0D10] px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-3xl pb-20">
        {/* Trail Overview Header */}
        <div className="rounded-2xl border border-[#222836] bg-[#12151C] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#ECEFF4]">
                {activeBoard?.title ?? "Active Quests"}
              </h1>
              {activeBoard?.description && (
                <p className="mt-1 max-w-xl text-[13.5px] leading-relaxed text-[#8E96A4]">
                  {activeBoard.description}
                </p>
              )}
            </div>

            <div className="text-right">
              <div className="font-mono-tabular text-[20px] font-semibold text-[#10B981]">
                {evaluation.completionPercentage}%
              </div>
              <div className="font-mono-tabular text-[11.5px] text-[#7D8697]">
                {evaluation.completedCount} of {evaluation.totalActiveCount} milestones
              </div>
            </div>
          </div>

          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#1B202C]">
            <div
              className="h-full rounded-full bg-[#10B981] transition-all duration-300"
              style={{ width: `${evaluation.completionPercentage}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[12px] text-[#8E96A4]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              <strong className="font-mono-tabular text-[#ECEFF4]">
                {breakdown.inProgress.length}
              </strong>{" "}
              in progress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#3B82F6]" />
              <strong className="font-mono-tabular text-[#ECEFF4]">
                {breakdown.available.length}
              </strong>{" "}
              unlocked & ready
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#343C4E]" />
              <strong className="font-mono-tabular text-[#9BA4B5]">{lockedCount}</strong> waiting
              downstream
            </span>
          </div>
        </div>

        {/* All Completed State */}
        {breakdown.inProgress.length === 0 &&
          breakdown.available.length === 0 &&
          evaluation.totalActiveCount > 0 && (
            <div className="mt-6 rounded-2xl border border-[#10B981]/35 bg-[#101A17] p-6 text-center">
              <h2 className="text-[16px] font-semibold text-[#ECEFF4]">
                Every milestone on this trail is complete
              </h2>
              <p className="mt-1 text-[13.5px] text-[#8E96A4]">
                Open the Skill Trail canvas to branch deeper tiers or start a new trail.
              </p>
              <button
                type="button"
                onClick={() => setActiveView("canvas")}
                className="mt-4 rounded-lg bg-[#10B981] px-4 py-2 text-[13px] font-medium text-[#0B0D10] hover:bg-[#34D399]"
              >
                Open Skill Trail canvas
              </button>
            </div>
          )}

        {/* Section 1: In Progress */}
        {breakdown.inProgress.length > 0 && (
          <section className="mt-7">
            <div className="mb-3 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              <h2 className="text-[14px] font-semibold text-[#ECEFF4]">Active focus</h2>
              <span className="font-mono-tabular text-[12px] text-[#7D8697]">
                ({breakdown.inProgress.length})
              </span>
            </div>
            <div className="space-y-3">
              {breakdown.inProgress.map((item) => (
                <QuestCard key={item.node.id} item={item} />
              ))}
            </div>
          </section>
        )}

        {/* Section 2: Ready / Available (Sorted by Downstream Leverage) */}
        {breakdown.available.length > 0 && (
          <section className="mt-7">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#3B82F6]" />
                <h2 className="text-[14px] font-semibold text-[#ECEFF4]">Ready to start</h2>
                <span className="font-mono-tabular text-[12px] text-[#7D8697]">
                  ({breakdown.available.length})
                </span>
              </div>
              <span className="text-[11.5px] text-[#6D7688]">Sorted by unlock impact</span>
            </div>
            <div className="space-y-3">
              {breakdown.available.map((item) => (
                <QuestCard key={item.node.id} item={item} />
              ))}
            </div>
          </section>
        )}

        {/* Section 3: Completed Milestones (Collapsible) */}
        {breakdown.recentlyCompleted.length > 0 && (
          <section className="mt-8 border-t border-[#1E2330] pt-5">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="flex items-center gap-2 text-[13.5px] font-medium text-[#8E96A4] hover:text-[#ECEFF4]"
            >
              {showCompleted ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
              <span>Completed milestones ({breakdown.recentlyCompleted.length})</span>
            </button>

            {showCompleted && (
              <div className="mt-3 space-y-2.5">
                {breakdown.recentlyCompleted.map((item) => (
                  <QuestCard key={item.node.id} item={item} />
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
