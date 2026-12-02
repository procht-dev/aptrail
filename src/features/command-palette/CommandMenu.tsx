"use client";

import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Compass, Download, FolderPlus, ListChecks, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

interface CommandMenuProps {
  onExportJson: () => void;
}

export function CommandMenu({ onExportJson }: CommandMenuProps) {
  const isCommandOpen = useUiStore((s) => s.isCommandOpen);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const setActiveView = useUiStore((s) => s.setActiveView);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const requestLocateOnCanvas = useUiStore((s) => s.requestLocateOnCanvas);

  const nodes = useBoardStore((s) => s.nodes);
  const evaluation = useBoardStore((s) => s.evaluation);

  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isCommandOpen) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isCommandOpen]);

  const matchingNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nodes
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q))
      .slice(0, 8);
  }, [nodes, query]);

  if (!isCommandOpen) return null;

  const close = () => setCommandOpen(false);

  return (
    <div
      onClick={close}
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-start justify-center bg-[#393E46]/25 px-4 pt-[12vh] backdrop-blur-[3px] dark:bg-black/55"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-enter w-full max-w-lg overflow-hidden rounded-2xl border border-[#393E46]/12 bg-white shadow-[0_24px_60px_rgba(57,62,70,0.18),0_4px_14px_rgba(57,62,70,0.08)] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:shadow-[0_28px_70px_rgba(0,0,0,0.62)]"
      >
        <div className="flex items-center gap-2.5 border-b border-[#EEEEEE] px-4 py-3.5 dark:border-[#393E46]">
          <Search className="h-4 w-4 text-[#929AAB]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to skill node or run command..."
            className="w-full bg-transparent text-[14px] text-[#393E46] placeholder-[#929AAB] focus:outline-none dark:text-[#F7F7F7]"
          />
          <kbd className="font-mono-tabular rounded-md border border-[#393E46]/12 bg-[#EEEEEE] px-1.5 py-0.5 text-[10px] font-medium text-[#929AAB] dark:border-[#F7F7F7]/12 dark:bg-[#22252A]">
            Esc
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!query.trim() && (
            <div className="mb-2">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#929AAB]">
                Actions
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveView("canvas");
                  close();
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Compass className="h-4 w-4 text-[#929AAB]" />
                  Switch to Skill Trail canvas
                </span>
                <kbd className="font-mono-tabular rounded bg-[#F7F7F7] px-1.5 py-0.5 text-[10.5px] text-[#929AAB] dark:bg-[#22252A]">
                  1
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveView("quests");
                  close();
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <ListChecks className="h-4 w-4 text-[#929AAB]" />
                  Switch to Active Quests
                </span>
                <kbd className="font-mono-tabular rounded bg-[#F7F7F7] px-1.5 py-0.5 text-[10.5px] text-[#929AAB] dark:bg-[#22252A]">
                  2
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  close();
                  setLauncherOpen(true);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <FolderPlus className="h-4 w-4 text-[#929AAB]" />
                  New trail from template or JSON
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  close();
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Download className="h-4 w-4 text-[#929AAB]" />
                  Export portable .aptrail.json
                </span>
              </button>
            </div>
          )}

          <div>
            <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#929AAB]">
              Trail milestones
            </div>
            {matchingNodes.length === 0 ? (
              <p className="px-2.5 py-4 text-[13px] text-[#929AAB]">
                No milestones match &ldquo;{query}&rdquo;.
              </p>
            ) : (
              matchingNodes.map((n) => {
                const st = evaluation.evaluations[n.id]?.computedState ?? "locked";
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      requestLocateOnCanvas(n.id);
                      close();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
                  >
                    <span className="truncate">{n.title}</span>
                    <span className="font-mono-tabular ml-2 shrink-0 text-[11px] font-normal text-[#929AAB]">
                      {st.replace("_", " ")}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
