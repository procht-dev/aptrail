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
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close sidebar"
        onClick={() => setSidebarOpen(false)}
        className={`fixed inset-0 z-30 bg-ink/25 backdrop-blur-[2px] transition-opacity duration-200 md:hidden ${
          isSidebarOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        ref={sidebarRef}
        aria-label="Maps navigation"
        aria-hidden={!isSidebarOpen}
        inert={!isSidebarOpen ? true : undefined}
        className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col overflow-hidden border-ink/10 bg-panel/95 backdrop-blur-md transition-[width,transform,opacity,background-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] md:static md:z-30 ${
          isSidebarOpen
            ? "visible w-[264px] translate-x-0 border-r opacity-100"
            : "invisible pointer-events-none w-[264px] -translate-x-full border-r-0 opacity-0 md:w-0 md:translate-x-0"
        }`}
      >
        {/* Top Action Header */}
        <div className="flex items-center justify-between gap-2 border-b border-ink/10 px-3.5 py-3">
          <button
            type="button"
            onClick={() => setNewGoalModalOpen(true)}
            className="btn-press flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-contrast px-3 py-2 text-xs font-medium text-on-contrast shadow-xs hover:bg-contrast-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New map</span>
          </button>

          <button
            type="button"
            onClick={() => setLauncherOpen(true)}
            aria-label="Starter templates or import .aptrail.json"
            title="Starter templates or import .aptrail.json"
            className="btn-press flex h-8.5 w-8.5 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-ink/12 bg-card text-muted shadow-xs hover:text-ink dark:bg-subtle"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="btn-press flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-card hover:text-ink dark:hover:bg-hover md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Maps List */}
        <div className="flex min-h-0 flex-1 flex-col px-3 py-3">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              Maps ({boards.length})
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
                      ? "border-ink/12 bg-card font-semibold text-ink shadow-xs"
                      : "border-transparent text-ink/75 hover:bg-card/60 hover:text-ink"
                  }`}
                >
                  {isCurrent && (
                    <span className="pointer-events-none absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-contrast" />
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
                        isCurrent ? "text-ink" : "text-muted group-hover:text-ink"
                      }`}
                    />
                    <span className="truncate">{board.title}</span>
                  </button>

                  <div className="relative mr-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => toggleMenuForButton(e, menuKey, "active", board)}
                      aria-label={`Options for ${board.title}`}
                      aria-expanded={isMenuOpen}
                      aria-haspopup="menu"
                      title="Map options"
                      className={`btn-press cursor-pointer rounded-lg p-1.5 text-muted transition-opacity hover:bg-hover hover:text-ink dark:hover:bg-subtle ${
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
          <div className="mt-auto border-t border-ink/10 pt-2.5">
            <button
              type="button"
              onClick={() => setIsArchiveOpen((v) => !v)}
              aria-expanded={isArchiveOpen}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted hover:bg-card/60 hover:text-ink"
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
                  <p className="px-2 py-2 text-xs text-muted">No archived maps.</p>
                ) : (
                  archivedBoards.map((board) => {
                    const menuKey = `arch-${board.id}`;
                    const isMenuOpen = openMenu?.key === menuKey;
                    return (
                      <div
                        key={board.id}
                        data-goal-menu-root
                        className="group relative flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs text-muted hover:bg-card/60 hover:text-ink"
                      >
                        <span className="truncate pl-1">{board.title}</span>

                        <div className="relative ml-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => toggleMenuForButton(e, menuKey, "archived", board)}
                            aria-label={`Options for archived map ${board.title}`}
                            aria-expanded={isMenuOpen}
                            aria-haspopup="menu"
                            title="Archived map options"
                            className={`btn-press cursor-pointer rounded-lg p-1 text-muted transition-opacity hover:bg-hover hover:text-ink dark:hover:bg-subtle ${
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
            <div
              role="menu"
              className="animate-dropdown-enter w-36 rounded-xl border border-ink/12 bg-card p-1 shadow-[0_12px_28px_rgba(0,0,0,0.18)] dark:bg-subtle dark:shadow-[0_14px_34px_rgba(0,0,0,0.55)]"
            >
              {openMenu.kind === "active" ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!canMutateActiveBoard}
                    title={!canMutateActiveBoard ? "At least 1 active map is required" : undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      const targetId = openMenu.board.id;
                      setOpenMenu(null);
                      void archiveBoard(targetId);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-card"
                  >
                    <Archive className="h-3.5 w-3.5 text-muted" />
                    Archive
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!canMutateActiveBoard}
                    title={!canMutateActiveBoard ? "At least 1 active map is required" : undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      const targetBoard = openMenu.board;
                      setOpenMenu(null);
                      requestConfirm({
                        title: "Delete map?",
                        description: `Are you sure you want to delete "${targetBoard.title}" and all of its nodes? This cannot be undone.`,
                        confirmLabel: "Delete map",
                        onConfirm: () => deleteBoard(targetBoard.id),
                      });
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      const targetId = openMenu.board.id;
                      setOpenMenu(null);
                      void unarchiveBoard(targetId);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-hover dark:hover:bg-card"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5 text-muted" />
                    Restore
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      const targetBoard = openMenu.board;
                      setOpenMenu(null);
                      requestConfirm({
                        title: "Delete archived map?",
                        description: `Are you sure you want to permanently delete "${targetBoard.title}"? This cannot be undone.`,
                        confirmLabel: "Delete",
                        onConfirm: () => deleteBoard(targetBoard.id),
                      });
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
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
