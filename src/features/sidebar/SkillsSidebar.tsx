"use client";

import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Compass, FolderPlus, Plus, Trash2, X } from "lucide-react";

export function SkillsSidebar() {
  const boards = useBoardStore((s) => s.boards);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const switchBoard = useBoardStore((s) => s.switchBoard);
  const deleteBoard = useBoardStore((s) => s.deleteBoard);

  const isSidebarOpen = useUiStore((s) => s.isSidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const setNewGoalModalOpen = useUiStore((s) => s.setNewGoalModalOpen);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const requestConfirm = useUiStore((s) => s.requestConfirm);

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        onClick={() => setSidebarOpen(false)}
        className={`fixed inset-0 z-30 bg-[#393E46]/25 backdrop-blur-[2px] transition-opacity duration-200 md:hidden ${
          isSidebarOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        aria-hidden={!isSidebarOpen}
        className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col overflow-hidden border-[#393E46]/10 bg-[#EEEEEE]/85 backdrop-blur-md transition-[width,transform,opacity,background-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]/92 md:static md:z-20 ${
          isSidebarOpen
            ? "w-[264px] translate-x-0 border-r opacity-100"
            : "pointer-events-none w-[264px] -translate-x-full border-r-0 opacity-0 md:w-0 md:translate-x-0"
        }`}
      >
        {/* Top Action Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#393E46]/10 px-3.5 py-3 dark:border-[#F7F7F7]/10">
          <button
            type="button"
            onClick={() => setNewGoalModalOpen(true)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#393E46] px-3 py-2 text-[12.5px] font-medium text-[#F7F7F7] shadow-[0_2px_8px_rgba(57,62,70,0.16)] hover:bg-[#2B2F36] dark:bg-[#EEEEEE] dark:text-[#22252A] dark:hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New goal</span>
          </button>

          <button
            type="button"
            onClick={() => setLauncherOpen(true)}
            title="Starter templates or import .aptrail.json"
            className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl border border-[#393E46]/12 bg-white text-[#929AAB] shadow-[0_1px_3px_rgba(57,62,70,0.05)] hover:text-[#393E46] dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:hover:text-[#F7F7F7]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#929AAB] hover:bg-white hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7] md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Base Goals / Skill Trails List */}
        <div className="flex min-h-0 flex-1 flex-col px-3 py-3">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#929AAB]">
              Goals ({boards.length})
            </span>
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto pb-4">
            {boards.map((board) => {
              const isCurrent = board.id === activeBoard?.id;
              return (
                <div
                  key={board.id}
                  className={`group relative flex items-center justify-between rounded-xl border px-2.5 py-2 text-[13px] transition-all duration-150 ${
                    isCurrent
                      ? "border-[#393E46]/12 bg-white font-semibold text-[#393E46] shadow-[0_2px_8px_rgba(57,62,70,0.07)] dark:border-[#F7F7F7]/12 dark:bg-[#323740] dark:text-[#F7F7F7] dark:shadow-[0_4px_12px_rgba(0,0,0,0.3)]"
                      : "border-transparent text-[#393E46]/75 hover:bg-white/60 hover:text-[#393E46] dark:text-[#EEEEEE]/70 dark:hover:bg-[#323740]/60 dark:hover:text-[#F7F7F7]"
                  }`}
                >
                  {isCurrent && (
                    <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#393E46] dark:bg-[#EEEEEE]" />
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      void switchBoard(board.id);
                      if (typeof window !== "undefined" && window.innerWidth < 768) {
                        setSidebarOpen(false);
                      }
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 pl-1 text-left"
                  >
                    <Compass
                      className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                        isCurrent
                          ? "text-[#393E46] dark:text-[#F7F7F7]"
                          : "text-[#929AAB] group-hover:text-[#393E46] dark:group-hover:text-[#F7F7F7]"
                      }`}
                    />
                    <span className="truncate">{board.title}</span>
                  </button>

                  {boards.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        requestConfirm({
                          title: "Delete goal?",
                          description: `Are you sure you want to delete "${board.title}" and all of its nodes? This cannot be undone.`,
                          confirmLabel: "Delete goal",
                          onConfirm: () => deleteBoard(board.id),
                        });
                      }}
                      title="Delete goal"
                      className="ml-1 hidden rounded-lg p-1 text-[#929AAB] hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/60 dark:hover:text-red-400 group-hover:inline-flex"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    </>
  );
}
