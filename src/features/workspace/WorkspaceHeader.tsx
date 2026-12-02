"use client";

import { getActiveQuests } from "@/core/dag/graph-queries";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  ChevronDown,
  Compass,
  Download,
  FolderPlus,
  ListChecks,
  PanelLeft,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";

interface WorkspaceHeaderProps {
  onExportJson: () => void;
}

export function WorkspaceHeader({ onExportJson }: WorkspaceHeaderProps) {
  const boards = useBoardStore((s) => s.boards);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const nodes = useBoardStore((s) => s.nodes);
  const edges = useBoardStore((s) => s.edges);
  const evaluation = useBoardStore((s) => s.evaluation);
  const switchBoard = useBoardStore((s) => s.switchBoard);
  const renameActiveBoard = useBoardStore((s) => s.renameActiveBoard);
  const deleteBoard = useBoardStore((s) => s.deleteBoard);

  const activeView = useUiStore((s) => s.activeView);
  const isSidebarOpen = useUiStore((s) => s.isSidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setActiveView = useUiStore((s) => s.setActiveView);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const requestConfirm = useUiStore((s) => s.requestConfirm);

  const [menuOpen, setMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");

  const actionableQuestCount = useMemo(() => {
    const q = getActiveQuests(nodes, edges, evaluation.evaluations);
    return q.inProgress.length + q.available.length;
  }, [nodes, edges, evaluation.evaluations]);

  return (
    <header className="relative z-30 flex h-[54px] shrink-0 items-center justify-between border-b border-[#393E46]/10 bg-[#F7F7F7]/92 px-3 backdrop-blur-md transition-colors duration-200 dark:border-[#F7F7F7]/10 dark:bg-[#22252A]/92 sm:px-4">
      {/* Left: Sidebar Toggle + Brand + Trail Switcher */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={toggleSidebar}
          title={isSidebarOpen ? "Hide goals sidebar" : "Show goals sidebar"}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
            isSidebarOpen
              ? "border-[#393E46]/15 bg-[#EEEEEE] text-[#393E46] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:text-[#F7F7F7]"
              : "border-transparent text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#2B2F36] dark:hover:text-[#F7F7F7]"
          }`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="hidden items-center gap-2 select-none sm:flex">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#393E46] text-[#F7F7F7] shadow-xs dark:bg-[#EEEEEE] dark:text-[#22252A]">
            <Compass className="h-3.5 w-3.5" />
          </div>
          <span className="text-[13.5px] font-semibold tracking-[-0.02em] text-[#393E46] dark:text-[#F7F7F7]">
            Aptrail
          </span>
        </div>

        <span className="hidden text-[#929AAB]/50 sm:inline">/</span>

        {isRenaming ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void renameActiveBoard(draftTitle);
              setIsRenaming(false);
            }}
            className="flex items-center gap-1"
          >
            <input
              type="text"
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={() => {
                void renameActiveBoard(draftTitle);
                setIsRenaming(false);
              }}
              className="w-44 rounded-lg border border-[#393E46]/35 bg-white px-2.5 py-1 text-[13px] text-[#393E46] focus:border-[#393E46] focus:outline-none dark:border-[#F7F7F7]/25 dark:bg-[#2B2F36] dark:text-[#F7F7F7]"
            />
          </form>
        ) : (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex max-w-[160px] items-center gap-1.5 rounded-lg px-2 py-1 text-[13.5px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:text-[#F7F7F7] dark:hover:bg-[#2B2F36] sm:max-w-[240px]"
            >
              <span className="truncate">{activeBoard?.title ?? "Loading..."}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#929AAB]" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
                <div className="animate-dropdown-enter absolute left-0 top-full z-40 mt-1.5 w-72 rounded-2xl border border-[#393E46]/12 bg-white p-1.5 shadow-[0_14px_36px_rgba(57,62,70,0.14),0_2px_6px_rgba(57,62,70,0.06)] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:shadow-[0_18px_46px_rgba(0,0,0,0.55)]">
                  <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[#929AAB]">
                    Your goals ({boards.length})
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    {boards.map((b) => {
                      const isCurrent = b.id === activeBoard?.id;
                      return (
                        <div
                          key={b.id}
                          className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] ${
                            isCurrent
                              ? "bg-[#EEEEEE] font-semibold text-[#393E46] dark:bg-[#393E46] dark:text-[#F7F7F7]"
                              : "text-[#393E46]/80 hover:bg-[#F7F7F7] hover:text-[#393E46] dark:text-[#EEEEEE]/80 dark:hover:bg-[#323740] dark:hover:text-[#F7F7F7]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              void switchBoard(b.id);
                              setMenuOpen(false);
                            }}
                            className="min-w-0 flex-1 truncate text-left"
                          >
                            {b.title}
                          </button>

                          <div className="ml-2 flex items-center gap-1">
                            {isCurrent && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDraftTitle(b.title);
                                  setMenuOpen(false);
                                  setIsRenaming(true);
                                }}
                                title="Rename goal"
                                className="rounded-md p-1 text-[#929AAB] hover:bg-white hover:text-[#393E46] dark:hover:bg-[#22252A] dark:hover:text-[#F7F7F7]"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                            {boards.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMenuOpen(false);
                                  requestConfirm({
                                    title: "Delete goal?",
                                    description: `Are you sure you want to delete "${b.title}" and all of its nodes? This cannot be undone.`,
                                    confirmLabel: "Delete goal",
                                    onConfirm: () => deleteBoard(b.id),
                                  });
                                }}
                                title="Delete goal"
                                className="rounded-md p-1 text-[#929AAB] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-1 border-t border-[#EEEEEE] pt-1 dark:border-[#393E46]">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setLauncherOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-[12.5px] font-medium text-[#393E46] hover:bg-[#F7F7F7] dark:text-[#F7F7F7] dark:hover:bg-[#323740]"
                    >
                      <FolderPlus className="h-3.5 w-3.5 text-[#929AAB]" />
                      Starter templates or import JSON
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Center: Dual-View Switcher */}
      <div className="flex items-center rounded-xl border border-[#393E46]/10 bg-[#EEEEEE] p-0.5 dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]">
        <button
          type="button"
          onClick={() => setActiveView("canvas")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-[12.5px] font-medium ${
            activeView === "canvas"
              ? "bg-white text-[#393E46] shadow-[0_1px_4px_rgba(57,62,70,0.10)] dark:bg-[#393E46] dark:text-[#F7F7F7] dark:shadow-sm"
              : "text-[#929AAB] hover:text-[#393E46] dark:hover:text-[#F7F7F7]"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          <span>Skill trail</span>
          <kbd className="font-mono-tabular hidden text-[10px] text-[#929AAB] md:inline">1</kbd>
        </button>

        <button
          type="button"
          onClick={() => setActiveView("quests")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-[12.5px] font-medium ${
            activeView === "quests"
              ? "bg-white text-[#393E46] shadow-[0_1px_4px_rgba(57,62,70,0.10)] dark:bg-[#393E46] dark:text-[#F7F7F7] dark:shadow-sm"
              : "text-[#929AAB] hover:text-[#393E46] dark:hover:text-[#F7F7F7]"
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          <span>Active quests</span>
          <span
            className={`font-mono-tabular rounded-full px-1.5 py-0.2 text-[10.5px] ${
              activeView === "quests"
                ? "bg-[#393E46] text-[#F7F7F7] dark:bg-[#EEEEEE] dark:text-[#22252A]"
                : "bg-[#393E46]/10 text-[#393E46] dark:bg-[#F7F7F7]/12 dark:text-[#F7F7F7]"
            }`}
          >
            {actionableQuestCount}
          </span>
        </button>
      </div>

      {/* Right: Completion Stat + Export + Command Palette */}
      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-2 rounded-xl border border-[#393E46]/10 bg-white px-2.5 py-1.5 shadow-[0_1px_2px_rgba(57,62,70,0.04)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36] lg:flex">
          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#EEEEEE] dark:bg-[#22252A]">
            <div
              className="h-full rounded-full bg-[#393E46] transition-all duration-300 ease-out dark:bg-[#EEEEEE]"
              style={{ width: `${evaluation.completionPercentage}%` }}
            />
          </div>
          <span className="font-mono-tabular text-[11.5px] font-medium text-[#393E46] dark:text-[#F7F7F7]">
            {evaluation.completedCount}/{evaluation.totalActiveCount}
          </span>
        </div>

        <button
          type="button"
          onClick={onExportJson}
          title="Export .aptrail.json"
          className="hidden items-center gap-1.5 rounded-xl border border-[#393E46]/12 bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#393E46] shadow-[0_1px_2px_rgba(57,62,70,0.04)] hover:bg-[#EEEEEE] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:text-[#F7F7F7] dark:hover:bg-[#393E46] sm:inline-flex"
        >
          <Download className="h-3.5 w-3.5 text-[#929AAB]" />
          <span className="hidden xl:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          title="Command palette (Ctrl+K)"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#393E46]/12 bg-white px-2.5 py-1.5 text-[12px] text-[#929AAB] shadow-[0_1px_2px_rgba(57,62,70,0.04)] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
        >
          <Search className="h-3.5 w-3.5" />
          <kbd className="font-mono-tabular hidden text-[10.5px] text-[#929AAB] sm:inline">
            Ctrl K
          </kbd>
        </button>
      </div>
    </header>
  );
}
