"use client";

import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Compass, Download, FolderPlus, ListChecks, Search, Sparkles } from "lucide-react";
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
  const runAutoLayout = useBoardStore((s) => s.runAutoLayout);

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
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#2B3346] bg-[#141821] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[#222836] px-4 py-3">
          <Search className="h-4 w-4 text-[#7D8697]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to skill node or run command..."
            className="w-full bg-transparent text-[14px] text-[#ECEFF4] placeholder-[#687285] focus:outline-none"
          />
          <kbd className="font-mono-tabular rounded border border-[#2B3244] bg-[#0E1117] px-1.5 py-0.5 text-[10px] text-[#7D8697]">
            Esc
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!query.trim() && (
            <div className="mb-2">
              <div className="px-2.5 py-1 text-[11px] font-medium text-[#6D7688]">Actions</div>
              <button
                type="button"
                onClick={() => {
                  setActiveView("canvas");
                  close();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] text-[#D8DEE9] hover:bg-[#1E2432]"
              >
                <span className="inline-flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[#60A5FA]" />
                  Switch to Skill Trail canvas
                </span>
                <kbd className="font-mono-tabular text-[11px] text-[#6D7688]">1</kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveView("quests");
                  close();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] text-[#D8DEE9] hover:bg-[#1E2432]"
              >
                <span className="inline-flex items-center gap-2">
                  <ListChecks className="h-4 w-4 text-[#FBBF24]" />
                  Switch to Active Quests
                </span>
                <kbd className="font-mono-tabular text-[11px] text-[#6D7688]">2</kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  void runAutoLayout();
                  close();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] text-[#D8DEE9] hover:bg-[#1E2432]"
              >
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#10B981]" />
                  Tidy trail layout (ELK layered)
                </span>
                <kbd className="font-mono-tabular text-[11px] text-[#6D7688]">L</kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  close();
                  setLauncherOpen(true);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] text-[#D8DEE9] hover:bg-[#1E2432]"
              >
                <span className="inline-flex items-center gap-2">
                  <FolderPlus className="h-4 w-4 text-[#9BA4B5]" />
                  New trail from template or JSON
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  close();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] text-[#D8DEE9] hover:bg-[#1E2432]"
              >
                <span className="inline-flex items-center gap-2">
                  <Download className="h-4 w-4 text-[#9BA4B5]" />
                  Export portable .aptrail.json
                </span>
              </button>
            </div>
          )}

          <div>
            <div className="px-2.5 py-1 text-[11px] font-medium text-[#6D7688]">
              Trail milestones
            </div>
            {matchingNodes.length === 0 ? (
              <p className="px-2.5 py-4 text-[13px] text-[#6D7688]">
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
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] text-[#ECEFF4] hover:bg-[#1E2432]"
                  >
                    <span className="truncate">{n.title}</span>
                    <span className="font-mono-tabular ml-2 shrink-0 text-[11px] text-[#7D8697]">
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
