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
  Plus,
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
  const setAddSkillModalOpen = useUiStore((s) => s.setAddSkillModalOpen);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);

  const [menuOpen, setMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");

  const actionableQuestCount = useMemo(() => {
    const q = getActiveQuests(nodes, edges, evaluation.evaluations);
    return q.inProgress.length + q.available.length;
  }, [nodes, edges, evaluation.evaluations]);

  return (
    <header className="relative z-30 flex h-[52px] shrink-0 items-center justify-between border-b border-[#1D2434] bg-[#090C13]/95 px-3 backdrop-blur-md sm:px-4">
      {/* Left: Sidebar Toggle + Brand + Trail Switcher */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={toggleSidebar}
          title={isSidebarOpen ? "Hide skills sidebar" : "Show skills sidebar"}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            isSidebarOpen
              ? "border-[#2D3850] bg-[#151C2B] text-[#93C5FD]"
              : "border-transparent text-[#7D8697] hover:bg-[#141A26] hover:text-white"
          }`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="hidden items-center gap-1.5 select-none sm:flex">
          <div className="flex h-6 w-6 items-center justify-center rounded-md border border-[#2E384D] bg-[#131926] text-[#60A5FA]">
            <Compass className="h-3.5 w-3.5" />
          </div>
          <span className="text-[13.5px] font-semibold tracking-[-0.02em] text-[#ECEFF4]">
            Aptrail
          </span>
        </div>

        <span className="hidden text-[#293246] sm:inline">/</span>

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
              className="w-44 rounded-md border border-[#3B82F6] bg-[#111622] px-2 py-1 text-[13px] text-[#ECEFF4] focus:outline-none"
            />
          </form>
        ) : (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex max-w-[160px] items-center gap-1.5 rounded-lg px-2 py-1 text-[13.5px] font-medium text-[#ECEFF4] hover:bg-[#151B28] sm:max-w-[240px]"
            >
              <span className="truncate">{activeBoard?.title ?? "Loading..."}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#7D8697]" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
                <div className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-[#283248] bg-[#111622] p-1.5 shadow-2xl">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-[#6D7688]">
                    Your skill trails ({boards.length})
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    {boards.map((b) => {
                      const isCurrent = b.id === activeBoard?.id;
                      return (
                        <div
                          key={b.id}
                          className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] ${
                            isCurrent
                              ? "bg-[#1C2538] font-medium text-[#ECEFF4]"
                              : "text-[#B8C1D1] hover:bg-[#171E2E]"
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
                                title="Rename trail"
                                className="rounded p-1 text-[#7D8697] hover:text-[#ECEFF4]"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                            {boards.length > 1 && (
                              <button
                                type="button"
                                onClick={() => void deleteBoard(b.id)}
                                title="Delete trail"
                                className="rounded p-1 text-[#7D8697] hover:text-red-400"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-1 border-t border-[#1F2738] pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setLauncherOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-[#60A5FA] hover:bg-[#171E2E]"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      New trail or import JSON
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Center: Dual-View Switcher */}
      <div className="flex items-center rounded-lg border border-[#20283A] bg-[#06080D] p-0.5">
        <button
          type="button"
          onClick={() => setActiveView("canvas")}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12.5px] font-medium transition-colors ${
            activeView === "canvas"
              ? "bg-[#192132] text-[#ECEFF4] shadow-sm"
              : "text-[#7D8697] hover:text-[#C8D0DF]"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          <span>Skill trail</span>
          <kbd className="font-mono-tabular hidden text-[10px] text-[#616A7C] md:inline">1</kbd>
        </button>

        <button
          type="button"
          onClick={() => setActiveView("quests")}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12.5px] font-medium transition-colors ${
            activeView === "quests"
              ? "bg-[#192132] text-[#ECEFF4] shadow-sm"
              : "text-[#7D8697] hover:text-[#C8D0DF]"
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          <span>Active quests</span>
          <span className="font-mono-tabular rounded-full bg-[#3B82F6]/20 px-1.5 py-0.2 text-[10.5px] text-[#93C5FD]">
            {actionableQuestCount}
          </span>
        </button>
      </div>

      {/* Right: Quick Add Skill + Completion Stat + Export + Command Palette */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAddSkillModalOpen(true)}
          className="hidden items-center gap-1 rounded-lg border border-[#3B82F6]/45 bg-[#3B82F6]/15 px-2.5 py-1.5 text-[12px] font-medium text-[#E0F2FE] hover:bg-[#3B82F6]/25 md:inline-flex"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add skill</span>
        </button>

        <div className="hidden items-center gap-2 rounded-lg border border-[#1E2638] bg-[#111622] px-2.5 py-1 lg:flex">
          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#1C2333]">
            <div
              className="h-full rounded-full bg-[#10B981] transition-all duration-300"
              style={{ width: `${evaluation.completionPercentage}%` }}
            />
          </div>
          <span className="font-mono-tabular text-[11.5px] text-[#C8D0DF]">
            {evaluation.completedCount}/{evaluation.totalActiveCount}
          </span>
        </div>

        <button
          type="button"
          onClick={onExportJson}
          title="Export .aptrail.json"
          className="hidden items-center gap-1.5 rounded-lg border border-[#232C40] bg-[#121724] px-2.5 py-1.5 text-[12px] text-[#C8D0DF] hover:border-[#3B82F6] sm:inline-flex"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          title="Command palette (Ctrl+K)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#232C40] bg-[#121724] px-2.5 py-1.5 text-[12px] text-[#9BA4B5] hover:border-[#3B82F6] hover:text-[#ECEFF4]"
        >
          <Search className="h-3.5 w-3.5" />
          <kbd className="font-mono-tabular hidden text-[10.5px] text-[#6D7688] sm:inline">
            Ctrl K
          </kbd>
        </button>
      </div>
    </header>
  );
}
