"use client";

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
  Settings,
} from "lucide-react";
import { useMemo, useState } from "react";

interface WorkspaceHeaderProps {
  onExportJson: () => void;
}

export function WorkspaceHeader({ onExportJson }: WorkspaceHeaderProps) {
  const boards = useBoardStore((s) => s.boards);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const evaluation = useBoardStore((s) => s.evaluation);
  const switchBoard = useBoardStore((s) => s.switchBoard);
  const renameActiveBoard = useBoardStore((s) => s.renameActiveBoard);

  const activeView = useUiStore((s) => s.activeView);
  const isSidebarOpen = useUiStore((s) => s.isSidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setActiveView = useUiStore((s) => s.setActiveView);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);

  const [menuOpen, setMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");

  const actionableQuestCount = useMemo(() => {
    let count = 0;
    for (const ev of Object.values(evaluation.evaluations)) {
      if (ev.computedState === "in_progress" || ev.computedState === "available") {
        count++;
      }
    }
    return count;
  }, [evaluation.evaluations]);

  return (
    <header className="relative z-30 flex h-[54px] shrink-0 items-center justify-between border-b border-ink/10 bg-canvas/92 px-3 backdrop-blur-md transition-colors duration-200 sm:px-4">
      {/* Left: Sidebar Toggle + Brand + Map Switcher */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={isSidebarOpen ? "Hide maps sidebar" : "Show maps sidebar"}
          aria-expanded={isSidebarOpen}
          title={isSidebarOpen ? "Hide maps sidebar" : "Show maps sidebar"}
          className={`btn-press flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
            isSidebarOpen
              ? "border-ink/15 bg-panel text-ink"
              : "border-transparent text-muted hover:bg-panel hover:text-ink"
          }`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="hidden items-center gap-2 select-none sm:flex">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-contrast text-on-contrast shadow-xs">
            <Compass className="h-3.5 w-3.5" />
          </div>
          <span className="text-[13px] font-semibold tracking-[-0.02em] text-ink">Aptrail</span>
        </div>

        <span className="hidden text-muted/50 sm:inline">/</span>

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
              aria-label="Rename active map"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={() => {
                void renameActiveBoard(draftTitle);
                setIsRenaming(false);
              }}
              className="w-44 rounded-lg border border-ink/30 bg-card px-2.5 py-1 text-[13px] text-ink focus:border-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/35 dark:bg-panel"
            />
          </form>
        ) : (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Switch map"
              className="btn-press flex max-w-[160px] items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] font-medium text-ink hover:bg-panel sm:max-w-[240px]"
            >
              <span className="truncate">{activeBoard?.title ?? "Loading..."}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
            </button>

            {menuOpen && (
              <>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Close map switcher"
                  className="fixed inset-0 z-30 cursor-default bg-transparent"
                  onClick={() => setMenuOpen(false)}
                />
                <div
                  role="menu"
                  className="animate-dropdown-enter absolute left-0 top-full z-40 mt-1.5 w-72 rounded-2xl border border-ink/12 bg-card p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.16)] dark:bg-panel dark:shadow-[0_18px_46px_rgba(0,0,0,0.55)]"
                >
                  <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                    Your maps ({boards.length})
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    {boards.map((b) => {
                      const isCurrent = b.id === activeBoard?.id;
                      return (
                        <div
                          key={b.id}
                          className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] ${
                            isCurrent
                              ? "bg-hover font-semibold text-ink"
                              : "text-ink/80 hover:bg-subtle hover:text-ink"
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

                          {isCurrent && (
                            <button
                              type="button"
                              onClick={() => {
                                setDraftTitle(b.title);
                                setMenuOpen(false);
                                setIsRenaming(true);
                              }}
                              title="Rename map"
                              className="btn-press ml-2 rounded-md p-1 text-muted hover:bg-card hover:text-ink dark:hover:bg-subtle"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-1 border-t border-hairline pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setLauncherOpen(true);
                      }}
                      className="btn-press flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-ink hover:bg-subtle"
                    >
                      <FolderPlus className="h-3.5 w-3.5 text-muted" />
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
      <div className="flex items-center rounded-xl border border-ink/10 bg-panel p-0.5">
        <button
          type="button"
          onClick={() => setActiveView("canvas")}
          className={`btn-press flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium ${
            activeView === "canvas"
              ? "bg-card text-ink shadow-xs dark:bg-hover"
              : "text-muted hover:text-ink"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          <span>Skill trail</span>
          <kbd className="font-mono-tabular hidden text-[11px] text-muted md:inline">1</kbd>
        </button>

        <button
          type="button"
          onClick={() => setActiveView("quests")}
          className={`btn-press flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium ${
            activeView === "quests"
              ? "bg-card text-ink shadow-xs dark:bg-hover"
              : "text-muted hover:text-ink"
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          <span>Active quests</span>
          <span
            className={`font-mono-tabular rounded-full px-1.5 py-0.2 text-[11px] ${
              activeView === "quests" ? "bg-contrast text-on-contrast" : "bg-ink/10 text-ink"
            }`}
          >
            {actionableQuestCount}
          </span>
        </button>
      </div>

      {/* Right: Completion Stat + Export + Settings + Command Palette */}
      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-2 rounded-xl border border-ink/10 bg-card px-2.5 py-1.5 shadow-xs dark:bg-panel lg:flex">
          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-panel dark:bg-subtle">
            <div
              className="h-full rounded-full bg-contrast transition-all duration-300 ease-out"
              style={{ width: `${evaluation.completionPercentage}%` }}
            />
          </div>
          <span className="font-mono-tabular text-[11px] font-medium text-ink">
            {evaluation.completedCount}/{evaluation.totalActiveCount}
          </span>
        </div>

        <button
          type="button"
          onClick={onExportJson}
          aria-label="Export .aptrail.json"
          title="Export .aptrail.json"
          className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-ink/12 bg-card px-2.5 py-1.5 text-xs font-medium text-ink shadow-xs hover:bg-hover dark:bg-panel"
        >
          <Download className="h-3.5 w-3.5 text-muted" />
          <span className="hidden xl:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView(activeView === "settings" ? "canvas" : "settings")}
          title="Settings"
          aria-label="Settings"
          aria-pressed={activeView === "settings"}
          className={`btn-press inline-flex items-center justify-center rounded-xl border p-1.5 text-xs shadow-xs transition-colors ${
            activeView === "settings"
              ? "border-contrast bg-contrast text-on-contrast"
              : "border-ink/12 bg-card text-muted hover:bg-hover hover:text-ink dark:bg-panel"
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label="Open command palette (Ctrl+K)"
          title="Command palette (Ctrl+K)"
          className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-ink/12 bg-card px-2.5 py-1.5 text-xs text-muted shadow-xs hover:bg-hover hover:text-ink dark:bg-panel"
        >
          <Search className="h-3.5 w-3.5" />
          <kbd className="font-mono-tabular hidden text-[11px] text-muted sm:inline">Ctrl K</kbd>
        </button>
      </div>
    </header>
  );
}
