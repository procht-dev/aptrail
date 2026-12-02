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

function QuestCard({ item, index }: { item: QuestItem; index: number }) {
  const { node, evaluation, breadcrumb, leverage } = item;
  const toggleNodeCompletion = useBoardStore((s) => s.toggleNodeCompletion);
  const setNodeManualStatus = useBoardStore((s) => s.setNodeManualStatus);
  const incrementNumericMetric = useBoardStore((s) => s.incrementNumericMetric);
  const toggleChecklistItem = useBoardStore((s) => s.toggleChecklistItem);

  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const isEditMode = useUiStore((s) => s.isEditMode);
  const selectNode = useUiStore((s) => s.selectNode);
  const requestLocateOnCanvas = useUiStore((s) => s.requestLocateOnCanvas);

  const isSelected = selectedNodeId === node.id;
  const isDone =
    evaluation.computedState === "completed" || evaluation.computedState === "mastered";
  const isInProgress = evaluation.computedState === "in_progress";

  return (
    <div
      style={{ animationDelay: `${Math.min(index * 28, 160)}ms` }}
      onClick={() => selectNode(node.id, { openInspector: isEditMode })}
      className={`animate-quest-enter group cursor-pointer rounded-2xl border p-4 transition-all duration-150 ${
        isSelected
          ? "border-[#393E46]/35 bg-white shadow-[0_8px_24px_rgba(57,62,70,0.10)] dark:border-[#F7F7F7]/30 dark:bg-[#323740] dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
          : isDone
            ? "border-[#393E46]/8 bg-[#EEEEEE]/60 hover:bg-[#EEEEEE] dark:border-[#F7F7F7]/8 dark:bg-[#2B2F36]/60 dark:hover:bg-[#2B2F36]"
            : "border-[#393E46]/10 bg-white shadow-[0_2px_10px_rgba(57,62,70,0.05)] hover:-translate-y-[1px] hover:border-[#393E46]/22 hover:shadow-[0_8px_22px_rgba(57,62,70,0.09)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36] dark:shadow-[0_4px_14px_rgba(0,0,0,0.3)] dark:hover:border-[#F7F7F7]/22 dark:hover:bg-[#323740]"
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Primary Check Action */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleNodeCompletion(node.id);
          }}
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
            isDone
              ? "border-[#393E46] bg-[#393E46] text-[#F7F7F7] dark:border-[#EEEEEE] dark:bg-[#EEEEEE] dark:text-[#22252A]"
              : isInProgress
                ? "border-[#D97706] bg-[#FEF3C7]/60 text-[#D97706] hover:bg-[#FEF3C7] dark:bg-[#D97706]/20 dark:text-[#FCD34D]"
                : "border-[#393E46]/35 bg-[#F7F7F7] text-transparent hover:border-[#393E46] hover:text-[#393E46] dark:border-[#F7F7F7]/30 dark:bg-[#22252A] dark:hover:border-[#F7F7F7] dark:hover:text-[#F7F7F7]"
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
              <span className="truncate text-[11.5px] font-medium text-[#929AAB]">
                {breadcrumb.join(" › ")}
              </span>
            ) : (
              <span className="text-[11.5px] font-medium text-[#929AAB]">Root milestone</span>
            )}

            <div className="flex items-center gap-1.5">
              {!isDone && leverage.directUnlockCount > 0 && (
                <span className="font-mono-tabular inline-flex items-center gap-1 rounded-full border border-[#393E46]/12 bg-[#EEEEEE] px-2 py-0.5 text-[11px] font-medium text-[#393E46] dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7]">
                  <Sparkles className="h-2.5 w-2.5 text-[#929AAB]" />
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
                className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-0.5 text-[11.5px] font-medium text-[#929AAB] hover:border-[#393E46]/12 hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:border-[#F7F7F7]/12 dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
              >
                <Compass className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Locate</span>
              </button>
            </div>
          </div>

          <h3
            className={`mt-0.5 text-[15px] font-semibold leading-snug ${
              isDone ? "text-[#929AAB] line-through" : "text-[#393E46] dark:text-[#F7F7F7]"
            }`}
          >
            {node.title}
          </h3>

          {node.summary && !isDone && (
            <p className="mt-1 text-[13px] leading-relaxed text-[#646B77] dark:text-[#C5CBD6]">
              {node.summary}
            </p>
          )}

          {/* Inline Numeric Counter Controls */}
          {!isDone && node.metricConfig.kind === "numeric" && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#393E46]/10 bg-[#F7F7F7] px-3 py-2.5 dark:border-[#F7F7F7]/10 dark:bg-[#22252A]"
            >
              <div className="min-w-[140px] flex-1">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#929AAB]">Progress</span>
                  <span className="font-mono-tabular font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                    {evaluation.progressLabel}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EEEEEE] dark:bg-[#2B2F36]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ease-out ${
                      isInProgress ? "bg-[#D97706]" : "bg-[#393E46] dark:bg-[#EEEEEE]"
                    }`}
                    style={{ width: `${Math.round(evaluation.progressFraction * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => incrementNumericMetric(node.id, -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#393E46]/12 bg-white text-[#393E46] hover:bg-[#EEEEEE] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
                  title="Decrement by 1"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => incrementNumericMetric(node.id, 1)}
                  className="font-mono-tabular flex h-8 items-center gap-1 rounded-lg bg-[#393E46] px-2.5 text-[12px] font-medium text-[#F7F7F7] hover:bg-[#2B2F36] dark:bg-[#EEEEEE] dark:text-[#22252A] dark:hover:bg-white"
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
                className="mt-3 space-y-1 rounded-xl border border-[#393E46]/10 bg-[#F7F7F7] p-2.5 dark:border-[#F7F7F7]/10 dark:bg-[#22252A]"
              >
                {node.metricConfig.items.map((sub) => (
                  <label
                    key={sub.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-[12.5px] hover:bg-[#EEEEEE] dark:hover:bg-[#2B2F36]"
                  >
                    <input
                      type="checkbox"
                      checked={sub.completed}
                      onChange={() => toggleChecklistItem(node.id, sub.id)}
                      className="h-4 w-4 rounded accent-[#393E46] dark:accent-[#EEEEEE]"
                    />
                    <span
                      className={
                        sub.completed
                          ? "text-[#929AAB] line-through"
                          : "text-[#393E46] dark:text-[#F7F7F7]"
                      }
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
                className="rounded-lg border border-[#393E46]/12 bg-[#F7F7F7] px-2.5 py-1 text-[11.5px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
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
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#929AAB] hover:text-[#393E46] dark:hover:text-[#F7F7F7]"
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
    <div className="h-full flex-1 overflow-y-auto bg-[#F7F7F7] px-4 py-6 transition-colors duration-200 dark:bg-[#22252A] sm:px-8">
      <div className="mx-auto max-w-3xl pb-20">
        {/* Trail Overview Header */}
        <div className="rounded-2xl border border-[#393E46]/10 bg-white p-5 shadow-[0_4px_16px_rgba(57,62,70,0.06)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36] dark:shadow-[0_6px_20px_rgba(0,0,0,0.35)]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#393E46] dark:text-[#F7F7F7]">
                {activeBoard?.title ?? "Active Quests"}
              </h1>
              {activeBoard?.description && (
                <p className="mt-1 max-w-xl text-[13.5px] leading-relaxed text-[#646B77] dark:text-[#C5CBD6]">
                  {activeBoard.description}
                </p>
              )}
            </div>

            <div className="text-right">
              <div className="font-mono-tabular text-[22px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                {evaluation.completionPercentage}%
              </div>
              <div className="font-mono-tabular text-[11.5px] text-[#929AAB]">
                {evaluation.completedCount} of {evaluation.totalActiveCount} milestones
              </div>
            </div>
          </div>

          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#EEEEEE] dark:bg-[#22252A]">
            <div
              className="h-full rounded-full bg-[#393E46] transition-all duration-300 ease-out dark:bg-[#EEEEEE]"
              style={{ width: `${evaluation.completionPercentage}%` }}
            />
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-4 text-[12px] text-[#929AAB]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#D97706]" />
              <strong className="font-mono-tabular font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                {breakdown.inProgress.length}
              </strong>{" "}
              in progress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#393E46] dark:bg-[#EEEEEE]" />
              <strong className="font-mono-tabular font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                {breakdown.available.length}
              </strong>{" "}
              unlocked & ready
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#929AAB]/60" />
              <strong className="font-mono-tabular font-semibold text-[#646B77] dark:text-[#C5CBD6]">
                {lockedCount}
              </strong>{" "}
              waiting downstream
            </span>
          </div>
        </div>

        {/* All Completed State */}
        {breakdown.inProgress.length === 0 &&
          breakdown.available.length === 0 &&
          evaluation.totalActiveCount > 0 && (
            <div className="mt-6 rounded-2xl border border-[#393E46]/15 bg-white p-6 text-center shadow-[0_4px_16px_rgba(57,62,70,0.06)] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36]">
              <h2 className="text-[16px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                Every milestone on this trail is complete
              </h2>
              <p className="mt-1 text-[13.5px] text-[#646B77] dark:text-[#C5CBD6]">
                Open the Skill Trail canvas to branch deeper tiers or start a new goal.
              </p>
              <button
                type="button"
                onClick={() => setActiveView("canvas")}
                className="mt-4 rounded-xl bg-[#393E46] px-4 py-2 text-[13px] font-medium text-[#F7F7F7] hover:bg-[#2B2F36] dark:bg-[#EEEEEE] dark:text-[#22252A] dark:hover:bg-white"
              >
                Open Skill Trail canvas
              </button>
            </div>
          )}

        {/* Section 1: In Progress */}
        {breakdown.inProgress.length > 0 && (
          <section className="mt-7">
            <div className="mb-3 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#D97706]" />
              <h2 className="text-[14px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                Active focus
              </h2>
              <span className="font-mono-tabular text-[12px] text-[#929AAB]">
                ({breakdown.inProgress.length})
              </span>
            </div>
            <div className="space-y-3">
              {breakdown.inProgress.map((item, idx) => (
                <QuestCard key={item.node.id} item={item} index={idx} />
              ))}
            </div>
          </section>
        )}

        {/* Section 2: Ready / Available (Sorted by Downstream Leverage) */}
        {breakdown.available.length > 0 && (
          <section className="mt-7">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#393E46] dark:bg-[#EEEEEE]" />
                <h2 className="text-[14px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                  Ready to start
                </h2>
                <span className="font-mono-tabular text-[12px] text-[#929AAB]">
                  ({breakdown.available.length})
                </span>
              </div>
              <span className="text-[11.5px] text-[#929AAB]">Sorted by unlock impact</span>
            </div>
            <div className="space-y-3">
              {breakdown.available.map((item, idx) => (
                <QuestCard key={item.node.id} item={item} index={idx} />
              ))}
            </div>
          </section>
        )}

        {/* Section 3: Completed Milestones (Collapsible) */}
        {breakdown.recentlyCompleted.length > 0 && (
          <section className="mt-8 border-t border-[#393E46]/10 pt-5 dark:border-[#F7F7F7]/10">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="flex items-center gap-2 text-[13.5px] font-medium text-[#929AAB] hover:text-[#393E46] dark:hover:text-[#F7F7F7]"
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
                {breakdown.recentlyCompleted.map((item, idx) => (
                  <QuestCard key={item.node.id} item={item} index={idx} />
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
