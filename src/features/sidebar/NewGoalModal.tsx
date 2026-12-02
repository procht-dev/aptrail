"use client";

import type { LayoutDirection } from "@/core/dag/types";
import { parseOutlineToPortableDoc } from "@/core/portable/outline-parser";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { ArrowDownUp, ArrowLeftRight, GitBranch, Layers, Orbit, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const OUTLINE_PLACEHOLDER = `- Main Goal (Title)
  - 1st Path
    - Child Path
    - Child Path
  - 2nd Path
    - Child Path
    - Child Path
      - Sub Path
        - Deep Step`;

export function NewGoalModal() {
  const isOpen = useUiStore((s) => s.isNewGoalModalOpen);
  const setNewGoalModalOpen = useUiStore((s) => s.setNewGoalModalOpen);
  const setEditMode = useUiStore((s) => s.setEditMode);

  const createBoardFromOutline = useBoardStore((s) => s.createBoardFromOutline);
  const createBlankBoard = useBoardStore((s) => s.createBlankBoard);

  const [outlineText, setOutlineText] = useState("");
  const [layoutDirection, setLayoutDirection] = useState<LayoutDirection>("RADIAL");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setOutlineText("");
      setLayoutDirection("RADIAL");
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const parsedPreview = useMemo(() => parseOutlineToPortableDoc(outlineText), [outlineText]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Tab") return;
    e.preventDefault();

    const target = e.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;

    if (e.shiftKey) {
      const lineStart = outlineText.lastIndexOf("\n", start - 1) + 1;
      const linePrefix = outlineText.slice(lineStart, lineStart + 2);
      if (linePrefix === "  ") {
        const next = outlineText.slice(0, lineStart) + outlineText.slice(lineStart + 2);
        setOutlineText(next);
        requestAnimationFrame(() => {
          target.selectionStart = Math.max(lineStart, start - 2);
          target.selectionEnd = Math.max(lineStart, end - 2);
        });
      } else if (outlineText[lineStart] === "\t" || outlineText[lineStart] === " ") {
        const next = outlineText.slice(0, lineStart) + outlineText.slice(lineStart + 1);
        setOutlineText(next);
        requestAnimationFrame(() => {
          target.selectionStart = Math.max(lineStart, start - 1);
          target.selectionEnd = Math.max(lineStart, end - 1);
        });
      }
      return;
    }

    const next = `${outlineText.slice(0, start)}  ${outlineText.slice(end)}`;
    setOutlineText(next);
    requestAnimationFrame(() => {
      target.selectionStart = start + 2;
      target.selectionEnd = start + 2;
    });
  };

  const handleGenerateFromOutline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedPreview || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await createBoardFromOutline(outlineText, layoutDirection);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkipToCanvas = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const firstLineTitle = parsedPreview?.document.board.title;
      await createBlankBoard(firstLineTitle, layoutDirection);
      setEditMode(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      onClick={() => setNewGoalModalOpen(false)}
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-[#393E46]/28 p-4 backdrop-blur-[3px] dark:bg-black/55"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-enter w-full max-w-xl overflow-hidden rounded-2xl border border-[#393E46]/12 bg-white shadow-[0_24px_60px_rgba(57,62,70,0.18),0_4px_14px_rgba(57,62,70,0.08)] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:shadow-[0_28px_70px_rgba(0,0,0,0.62)]"
      >
        <div className="flex items-center justify-between border-b border-[#EEEEEE] px-5 py-4 dark:border-[#393E46]">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#393E46] dark:text-[#F7F7F7]">
              Create a new goal map
            </h2>
            <p className="mt-0.5 text-[12px] text-[#929AAB]">
              Outline your goal hierarchy below, or skip straight to the canvas to build manually.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNewGoalModalOpen(false)}
            className="rounded-lg p-1.5 text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleGenerateFromOutline} className="space-y-4 p-5">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[12px] font-medium text-[#393E46] dark:text-[#F7F7F7]">
                Goal outline (indent with Tab / Shift+Tab or spaces)
              </label>
              {parsedPreview ? (
                <span className="font-mono-tabular inline-flex items-center gap-1.5 rounded-full border border-[#393E46]/15 bg-[#EEEEEE] px-2.5 py-0.5 text-[11px] font-medium text-[#393E46] dark:border-[#F7F7F7]/15 dark:bg-[#22252A] dark:text-[#F7F7F7]">
                  <Layers className="h-3 w-3 text-[#929AAB]" />
                  {parsedPreview.nodeCount} {parsedPreview.nodeCount === 1 ? "node" : "nodes"} ·{" "}
                  {parsedPreview.maxDepth} {parsedPreview.maxDepth === 1 ? "level" : "levels"}
                </span>
              ) : (
                <span className="text-[11px] text-[#929AAB]">Start with your main goal title</span>
              )}
            </div>

            <textarea
              autoFocus
              rows={10}
              value={outlineText}
              onChange={(e) => setOutlineText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={OUTLINE_PLACEHOLDER}
              spellCheck={false}
              className="font-mono-tabular w-full resize-y rounded-xl border border-[#393E46]/12 bg-[#F7F7F7] p-3.5 text-[12.5px] leading-relaxed text-[#393E46] placeholder-[#929AAB]/80 focus:border-[#393E46]/40 focus:bg-white focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:focus:border-[#F7F7F7]/35"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#393E46] dark:text-[#F7F7F7]">
              Node flow direction
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "RADIAL", label: "Outward (Radial)", icon: Orbit },
                  { id: "TB", label: "Top-to-Bottom", icon: ArrowDownUp },
                  { id: "LR", label: "Left-to-Right", icon: ArrowLeftRight },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = layoutDirection === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayoutDirection(opt.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-[12px] font-medium ${
                      active
                        ? "border-[#393E46] bg-[#393E46] text-[#F7F7F7] shadow-xs dark:border-[#EEEEEE] dark:bg-[#EEEEEE] dark:text-[#22252A]"
                        : "border-[#393E46]/12 bg-[#F7F7F7] text-[#393E46]/75 hover:bg-[#EEEEEE] hover:text-[#393E46] dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#EEEEEE]/75 dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEEEEE] pt-4 dark:border-[#393E46]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSkipToCanvas()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#393E46]/15 bg-[#F7F7F7] px-3.5 py-2 text-[12.5px] font-medium text-[#393E46] hover:bg-[#EEEEEE] disabled:opacity-50 dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
            >
              <GitBranch className="h-3.5 w-3.5 text-[#929AAB]" />
              <span>Skip & build manually on canvas</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNewGoalModalOpen(false)}
                className="rounded-xl px-3 py-2 text-[12.5px] font-medium text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!parsedPreview || isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#393E46] px-4 py-2 text-[12.5px] font-medium text-[#F7F7F7] shadow-[0_2px_8px_rgba(57,62,70,0.18)] hover:bg-[#2B2F36] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#EEEEEE] dark:text-[#22252A] dark:hover:bg-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Generate skill map</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
