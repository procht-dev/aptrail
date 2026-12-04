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
    <article
      style={{ animationDelay: `${Math.min(index * 28, 160)}ms` }}
      className={`animate-quest-enter group rounded-2xl border p-4 transition-all duration-150 ${
        isSelected
          ? "border-strong bg-card shadow-[0_8px_24px_rgba(57,62,70,0.10)] dark:bg-hover dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
          : isDone
            ? "border-hairline bg-subtle/60 hover:bg-subtle dark:bg-card/60 dark:hover:bg-card"
            : "border-hairline bg-card shadow-[0_2px_10px_rgba(57,62,70,0.05)] hover:-translate-y-[1px] hover:border-strong hover:shadow-[0_8px_22px_rgba(57,62,70,0.09)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.3)] dark:hover:bg-hover"
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Primary Check Action */}
        <button
          type="button"
          onClick={() => toggleNodeCompletion(node.id)}
          aria-label={isDone ? `Reopen ${node.title}` : `Mark ${node.title} completed`}
          className={`btn-press mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
            isDone
              ? "border-ink bg-contrast text-on-contrast"
              : isInProgress
                ? "border-[#D97706] bg-[#FEF3C7]/60 text-[#D97706] hover:bg-[#FEF3C7] dark:bg-[#D97706]/20 dark:text-[#FCD34D]"
                : "border-strong bg-canvas text-transparent hover:border-ink hover:text-ink"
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
              <span className="truncate text-[11px] font-medium text-muted">
                {breadcrumb.join(" › ")}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-muted">Root milestone</span>
            )}

            <div className="flex items-center gap-1.5">
              {!isDone && leverage.directUnlockCount > 0 && (
                <span className="font-mono-tabular inline-flex items-center gap-1 rounded-full border border-hairline bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink dark:bg-canvas">
                  <Sparkles className="h-2.5 w-2.5 text-muted" />
                  Unlocks {leverage.directUnlockCount}{" "}
                  {leverage.directUnlockCount === 1 ? "skill" : "skills"}
                </span>
              )}

              <button
                type="button"
                onClick={() => requestLocateOnCanvas(node.id)}
                aria-label={`Locate ${node.title} on Map canvas`}
                title="Locate on Map canvas"
                className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-0.5 text-[11px] font-medium text-muted hover:border-hairline hover:bg-subtle hover:text-ink"
              >
                <Compass className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Locate</span>
              </button>
            </div>
          </div>

          <h3 className="mt-0.5 text-[15px] font-semibold leading-snug">
            <button
              type="button"
              onClick={() => selectNode(node.id, { openInspector: isEditMode })}
              className={`text-left hover:underline focus:outline-none focus-visible:underline ${
                isDone ? "text-muted line-through" : "text-ink"
              }`}
            >
              {node.title}
            </button>
          </h3>

          {node.summary && !isDone && (
            <p className="mt-1 text-[13px] leading-relaxed text-body">{node.summary}</p>
          )}

          {/* Inline Numeric Counter Controls */}
          {!isDone && node.metricConfig.kind === "numeric" && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-canvas px-3 py-2.5">
              <div className="min-w-[140px] flex-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">Progress</span>
                  <span className="font-mono-tabular font-semibold text-ink">
                    {evaluation.progressLabel}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-subtle dark:bg-card">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ease-out ${
                      isInProgress ? "bg-[#D97706]" : "bg-contrast"
                    }`}
                    style={{ width: `${Math.round(evaluation.progressFraction * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => incrementNumericMetric(node.id, -1)}
                  aria-label={`Decrement ${node.title} by 1`}
                  className="btn-press flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-card text-ink hover:bg-subtle"
                  title="Decrement by 1"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => incrementNumericMetric(node.id, 1)}
                  aria-label={`Increment ${node.title} by 1`}
                  className="btn-press font-mono-tabular flex h-8 items-center gap-1 rounded-lg bg-contrast px-2.5 text-xs font-medium text-on-contrast hover:bg-contrast-hover"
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
              <div className="mt-3 space-y-1 rounded-xl border border-hairline bg-canvas p-2.5">
                {node.metricConfig.items.map((sub) => (
                  <label
                    key={sub.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-[13px] hover:bg-subtle dark:hover:bg-card"
                  >
                    <input
                      type="checkbox"
                      checked={sub.completed}
                      onChange={() => toggleChecklistItem(node.id, sub.id)}
                      className="h-4 w-4 rounded accent-ink"
                    />
                    <span className={sub.completed ? "text-muted line-through" : "text-ink"}>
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
                onClick={() => setNodeManualStatus(node.id, "in_progress")}
                className="btn-press rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-subtle"
              >
                Focus now
              </button>
            </div>
          )}

          {isDone && (
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNodeManualStatus(node.id, "idle")}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-muted hover:text-ink"
              >
                <RotateCcw className="h-3 w-3" />
                Reopen
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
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
    <div className="h-full flex-1 overflow-y-auto bg-canvas px-4 py-6 transition-colors duration-200 sm:px-8">
      <div className="mx-auto max-w-3xl pb-20">
        {/* Map Overview Header */}
        <div className="rounded-2xl border border-hairline bg-card p-5 shadow-[0_4px_16px_rgba(57,62,70,0.06)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.35)]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink">
                {activeBoard?.title ?? "Active Quests"}
              </h1>
              {activeBoard?.description && (
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-body">
                  {activeBoard.description}
                </p>
              )}
            </div>

            <div className="text-right">
              <div className="font-mono-tabular text-[22px] font-semibold text-ink">
                {evaluation.completionPercentage}%
              </div>
              <div className="font-mono-tabular text-[11px] text-muted">
                {evaluation.completedCount} of {evaluation.totalActiveCount} milestones
              </div>
            </div>
          </div>

          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-subtle dark:bg-canvas">
            <div
              className="h-full rounded-full bg-contrast transition-all duration-300 ease-out"
              style={{ width: `${evaluation.completionPercentage}%` }}
            />
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#D97706]" />
              <strong className="font-mono-tabular font-semibold text-ink">
                {breakdown.inProgress.length}
              </strong>{" "}
              in progress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-contrast" />
              <strong className="font-mono-tabular font-semibold text-ink">
                {breakdown.available.length}
              </strong>{" "}
              unlocked & ready
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-muted/60" />
              <strong className="font-mono-tabular font-semibold text-body">{lockedCount}</strong>{" "}
              waiting downstream
            </span>
          </div>
        </div>

        {/* Empty Map State */}
        {evaluation.totalActiveCount === 0 && (
          <div className="mt-6 rounded-2xl border border-hairline bg-card p-6 text-center shadow-[0_4px_16px_rgba(57,62,70,0.06)]">
            <h2 className="text-base font-semibold text-ink">No milestones on this map yet</h2>
            <p className="mt-1 text-sm text-body">
              Open the Map canvas to add nodes or start building your progression tree.
            </p>
            <button
              type="button"
              onClick={() => setActiveView("canvas")}
              className="btn-press mt-4 rounded-xl bg-contrast px-4 py-2 text-[13px] font-medium text-on-contrast hover:bg-contrast-hover"
            >
              Open Map canvas
            </button>
          </div>
        )}

        {/* All Completed State */}
        {breakdown.inProgress.length === 0 &&
          breakdown.available.length === 0 &&
          evaluation.totalActiveCount > 0 && (
            <div className="mt-6 rounded-2xl border border-hairline bg-card p-6 text-center shadow-[0_4px_16px_rgba(57,62,70,0.06)]">
              <h2 className="text-base font-semibold text-ink">
                Every milestone on this map is complete
              </h2>
              <p className="mt-1 text-sm text-body">
                Open the Map canvas to branch deeper nodes or start a new map.
              </p>
              <button
                type="button"
                onClick={() => setActiveView("canvas")}
                className="btn-press mt-4 rounded-xl bg-contrast px-4 py-2 text-[13px] font-medium text-on-contrast hover:bg-contrast-hover"
              >
                Open Map canvas
              </button>
            </div>
          )}

        {/* Section 1: In Progress */}
        {breakdown.inProgress.length > 0 && (
          <section className="mt-7">
            <div className="mb-3 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#D97706]" />
              <h2 className="text-sm font-semibold text-ink">Active focus</h2>
              <span className="font-mono-tabular text-xs text-muted">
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
                <span className="h-2 w-2 rounded-full bg-contrast" />
                <h2 className="text-sm font-semibold text-ink">Ready to start</h2>
                <span className="font-mono-tabular text-xs text-muted">
                  ({breakdown.available.length})
                </span>
              </div>
              <span className="text-[11px] text-muted">Sorted by unlock impact</span>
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
          <section className="mt-8 border-t border-hairline pt-5">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              aria-expanded={showCompleted}
              className="flex items-center gap-2 text-sm font-medium text-muted hover:text-ink"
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
