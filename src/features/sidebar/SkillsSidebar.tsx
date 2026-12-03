"use client";

import type { TrailBoard } from "@/core/dag/types";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  Compass,
  FolderPlus,
  MoreHorizontal,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface OpenGoalMenu {
  key: string;
  kind: "active" | "archived";
  board: TrailBoard;
  top: number;
  left: number;
  openUpward: boolean;
}

export function SkillsSidebar() {
  const boards = useBoardStore((s) => s.boards);
  const archivedBoards = useBoardStore((s) => s.archivedBoards);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const switchBoard = useBoardStore((s) => s.switchBoard);
  const archiveBoard = useBoardStore((s) => s.archiveBoard);
  const unarchiveBoard = useBoardStore((s) => s.unarchiveBoard);
  const deleteBoard = useBoardStore((s) => s.deleteBoard);

  const isSidebarOpen = useUiStore((s) => s.isSidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const setNewGoalModalOpen = useUiStore((s) => s.setNewGoalModalOpen);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const requestConfirm = useUiStore((s) => s.requestConfirm);

  const [openMenu, setOpenMenu] = useState<OpenGoalMenu | null>(null);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);

  // Close open triple-dot menu when clicking outside or resizing without blocking sidebar clicks
  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-goal-menu-root]")) return;
      setOpenMenu(null);
    };
    const handleResize = () => setOpenMenu(null);
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [openMenu]);

  const toggleMenuForButton = (
    e: React.MouseEvent<HTMLButtonElement>,
    key: string,
    kind: "active" | "archived",
    board: TrailBoard,
  ) => {
    e.stopPropagation();
    if (openMenu?.key === key) {
      setOpenMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 144;
    const menuEstimatedHeight = 88;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < menuEstimatedHeight && rect.top > menuEstimatedHeight;
    const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
    const top = openUpward ? Math.max(8, rect.top - 4) : rect.bottom + 4;
    setOpenMenu({ key, kind, board, top, left, openUpward });
  };

  const canMutateActiveBoard = boards.length > 1;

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
        ref={sidebarRef}
        aria-hidden={!isSidebarOpen}
        className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col overflow-hidden border-[#393E46]/10 bg-[#EEEEEE]/90 backdrop-blur-md transition-[width,transform,opacity,background-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]/95 md:static md:z-30 ${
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
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#393E46] px-3 py-2 text-[12.5px] font-medium text-[#F7F7F7] shadow-[0_2px_8px_rgba(57,62,70,0.16)] hover:bg-[#2B2F36] dark:bg-[#EEEEEE] dark:text-[#22252A] dark:hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New goal</span>
          </button>

          <button
            type="button"
            onClick={() => setLauncherOpen(true)}
            title="Starter templates or import .aptrail.json"
            className="flex h-8.5 w-8.5 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#393E46]/12 bg-white text-[#929AAB] shadow-[0_1px_3px_rgba(57,62,70,0.05)] hover:text-[#393E46] dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:hover:text-[#F7F7F7]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#929AAB] hover:bg-white hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7] md:hidden"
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

          <div
            onScroll={() => {
              if (openMenu) setOpenMenu(null);
            }}
            className="flex-1 space-y-1 overflow-y-auto pb-3"
          >
            {boards.map((board) => {
              const isCurrent = board.id === activeBoard?.id;
              const menuKey = `active-${board.id}`;
              const isMenuOpen = openMenu?.key === menuKey;

              return (
                <div
                  key={board.id}
                  data-goal-menu-root
                  className={`group relative flex items-center rounded-xl border text-[13px] transition-colors duration-150 ${
                    isCurrent
                      ? "border-[#393E46]/12 bg-white font-semibold text-[#393E46] shadow-[0_2px_8px_rgba(57,62,70,0.07)] dark:border-[#F7F7F7]/12 dark:bg-[#323740] dark:text-[#F7F7F7] dark:shadow-[0_4px_12px_rgba(0,0,0,0.3)]"
                      : "border-transparent text-[#393E46]/75 hover:bg-white/60 hover:text-[#393E46] dark:text-[#EEEEEE]/70 dark:hover:bg-[#323740]/60 dark:hover:text-[#F7F7F7]"
                  }`}
                >
                  {isCurrent && (
                    <span className="pointer-events-none absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#393E46] dark:bg-[#EEEEEE]" />
                  )}

                  {/* Full-area clickable button including padding */}
                  <button
                    type="button"
                    onClick={() => {
                      void switchBoard(board.id);
                      if (typeof window !== "undefined" && window.innerWidth < 768) {
                        setSidebarOpen(false);
                      }
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-3 py-2 text-left"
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

                  <div className="relative mr-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => toggleMenuForButton(e, menuKey, "active", board)}
                      title="Goal options"
                      className={`cursor-pointer rounded-lg p-1.5 text-[#929AAB] transition-opacity hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#22252A] dark:hover:text-[#F7F7F7] ${
                        isMenuOpen ? "opacity-100" : "opacity-65 group-hover:opacity-100"
                      }`}
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Archive Panel */}
          <div className="mt-auto border-t border-[#393E46]/10 pt-2.5 dark:border-[#F7F7F7]/10">
            <button
              type="button"
              onClick={() => setIsArchiveOpen((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#929AAB] hover:bg-white/60 hover:text-[#393E46] dark:hover:bg-[#323740]/60 dark:hover:text-[#F7F7F7]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Archive className="h-3.5 w-3.5" />
                Archive ({archivedBoards.length})
              </span>
              {isArchiveOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>

            {isArchiveOpen && (
              <div
                onScroll={() => {
                  if (openMenu) setOpenMenu(null);
                }}
                className="mt-1.5 max-h-44 space-y-1 overflow-y-auto pb-1"
              >
                {archivedBoards.length === 0 ? (
                  <p className="px-2 py-2 text-[11.5px] text-[#929AAB]">No archived goals.</p>
                ) : (
                  archivedBoards.map((board) => {
                    const menuKey = `arch-${board.id}`;
                    const isMenuOpen = openMenu?.key === menuKey;
                    return (
                      <div
                        key={board.id}
                        data-goal-menu-root
                        className="group relative flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] text-[#929AAB] hover:bg-white/60 hover:text-[#393E46] dark:hover:bg-[#323740]/60 dark:hover:text-[#F7F7F7]"
                      >
                        <span className="truncate pl-1">{board.title}</span>

                        <div className="relative ml-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => toggleMenuForButton(e, menuKey, "archived", board)}
                            title="Archived goal options"
                            className={`cursor-pointer rounded-lg p-1 text-[#929AAB] transition-opacity hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#22252A] dark:hover:text-[#F7F7F7] ${
                              isMenuOpen ? "opacity-100" : "opacity-65 group-hover:opacity-100"
                            }`}
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </aside>

      {openMenu &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-goal-menu-root
            style={{
              position: "fixed",
              top: openMenu.top,
              left: openMenu.left,
              transform: openMenu.openUpward ? "translateY(-100%)" : undefined,
              zIndex: 70,
            }}
          >
            <div className="animate-dropdown-enter w-36 rounded-xl border border-[#393E46]/12 bg-white p-1 shadow-[0_12px_28px_rgba(57,62,70,0.16)] dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:shadow-[0_14px_34px_rgba(0,0,0,0.55)]">
              {openMenu.kind === "active" ? (
                <>
                  <button
                    type="button"
                    disabled={!canMutateActiveBoard}
                    title={!canMutateActiveBoard ? "At least 1 active goal is required" : undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      const targetId = openMenu.board.id;
                      setOpenMenu(null);
                      void archiveBoard(targetId);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-[#393E46] hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#F7F7F7] dark:hover:bg-[#323740]"
                  >
                    <Archive className="h-3.5 w-3.5 text-[#929AAB]" />
                    Archive
                  </button>
                  <button
                    type="button"
                    disabled={!canMutateActiveBoard}
                    title={!canMutateActiveBoard ? "At least 1 active goal is required" : undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      const targetBoard = openMenu.board;
                      setOpenMenu(null);
                      requestConfirm({
                        title: "Delete goal?",
                        description: `Are you sure you want to delete "${targetBoard.title}" and all of its nodes? This cannot be undone.`,
                        confirmLabel: "Delete goal",
                        onConfirm: () => deleteBoard(targetBoard.id),
                      });
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const targetId = openMenu.board.id;
                      setOpenMenu(null);
                      void unarchiveBoard(targetId);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:text-[#F7F7F7] dark:hover:bg-[#323740]"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5 text-[#929AAB]" />
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const targetBoard = openMenu.board;
                      setOpenMenu(null);
                      requestConfirm({
                        title: "Delete archived goal?",
                        description: `Are you sure you want to permanently delete "${targetBoard.title}"? This cannot be undone.`,
                        confirmLabel: "Delete",
                        onConfirm: () => deleteBoard(targetBoard.id),
                      });
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
