"use client";

import type { ComputedState } from "@/core/dag/types";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Check, Compass, FolderPlus, Layers, Lock, Plus, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";

type SkillFilter = "all" | "ready" | "done" | "locked";

const STATE_DOT: Record<ComputedState, string> = {
  locked: "border border-[#475569] bg-transparent",
  available: "bg-[#60A5FA] shadow-[0_0_8px_rgba(96,165,250,0.7)]",
  in_progress: "bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.7)]",
  completed: "bg-[#10B981]",
  mastered: "bg-[#EAB308] shadow-[0_0_8px_rgba(234,179,8,0.7)]",
};

export function SkillsSidebar() {
  const boards = useBoardStore((s) => s.boards);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const nodes = useBoardStore((s) => s.nodes);
  const evaluation = useBoardStore((s) => s.evaluation);
  const switchBoard = useBoardStore((s) => s.switchBoard);
  const deleteBoard = useBoardStore((s) => s.deleteBoard);

  const isSidebarOpen = useUiStore((s) => s.isSidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const setHoveredNode = useUiStore((s) => s.setHoveredNode);
  const requestLocateOnCanvas = useUiStore((s) => s.requestLocateOnCanvas);
  const setAddSkillModalOpen = useUiStore((s) => s.setAddSkillModalOpen);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<SkillFilter>("all");

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nodes
      .filter((node) => {
        if (q && !node.title.toLowerCase().includes(q) && !node.summary.toLowerCase().includes(q)) {
          return false;
        }
        const st = evaluation.evaluations[node.id]?.computedState ?? "locked";
        if (filter === "ready") return st === "available" || st === "in_progress";
        if (filter === "done") return st === "completed" || st === "mastered";
        if (filter === "locked") return st === "locked";
        return true;
      })
      .sort((a, b) => {
        if (a.positionY !== b.positionY) return a.positionY - b.positionY;
        return a.positionX - b.positionX;
      });
  }, [nodes, evaluation.evaluations, search, filter]);

  if (!isSidebarOpen) return null;

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        onClick={() => setSidebarOpen(false)}
        className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[1px] md:hidden"
      />

      <aside className="fixed inset-y-0 left-0 z-40 flex w-[276px] shrink-0 flex-col border-r border-[#1F2636] bg-[#0B0E15]/96 backdrop-blur-md md:static md:z-20">
        {/* Top Action Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#1C2332] px-3.5 py-3">
          <button
            type="button"
            onClick={() => setAddSkillModalOpen(true)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#3B82F6]/50 bg-[#3B82F6]/15 px-3 py-1.5 text-[12.5px] font-medium text-[#E0F2FE] transition-colors hover:border-[#60A5FA] hover:bg-[#3B82F6]/25"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add skill</span>
          </button>

          <button
            type="button"
            onClick={() => setLauncherOpen(true)}
            title="New skill trail or import JSON"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#252E42] bg-[#131824] text-[#94A3B8] hover:border-[#60A5FA] hover:text-white"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#7D8697] hover:bg-[#181E2C] hover:text-white md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section 1: Skill Trails Switcher */}
        <div className="border-b border-[#1C2332] px-3 py-2.5">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-[11px] font-medium text-[#6D778C]">Skill trails</span>
            <button
              type="button"
              onClick={() => setLauncherOpen(true)}
              className="text-[11px] text-[#60A5FA] hover:underline"
            >
              + New trail
            </button>
          </div>

          <div className="max-h-32 space-y-0.5 overflow-y-auto">
            {boards.map((b) => {
              const isCurrent = b.id === activeBoard?.id;
              return (
                <div
                  key={b.id}
                  className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-[12.5px] transition-colors ${
                    isCurrent
                      ? "bg-[#172032] font-medium text-white"
                      : "text-[#94A3B8] hover:bg-[#131926] hover:text-[#E2E8F0]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void switchBoard(b.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <Compass
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isCurrent ? "text-[#60A5FA]" : "text-[#58637A]"
                      }`}
                    />
                    <span className="truncate">{b.title}</span>
                  </button>

                  {boards.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void deleteBoard(b.id)}
                      title="Delete trail"
                      className="ml-1 hidden rounded p-0.5 text-[#64748B] hover:text-red-400 group-hover:inline-flex"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 2: Skills Directory in Current Trail */}
        <div className="flex min-h-0 flex-1 flex-col px-3 pt-3">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6D778C]">
              <Layers className="h-3 w-3" />
              Skills in trail ({nodes.length})
            </span>
          </div>

          {/* Search Input */}
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5D677B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter skills..."
              className="w-full rounded-lg border border-[#20283A] bg-[#0F131D] py-1.5 pl-8 pr-2.5 text-[12px] text-[#ECEFF4] placeholder-[#596377] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          {/* State Filter Pills */}
          <div className="mb-2.5 grid grid-cols-4 gap-1 rounded-lg bg-[#111520] p-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "ready", label: "Ready" },
                { id: "done", label: "Done" },
                { id: "locked", label: "Locked" },
              ] as { id: SkillFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded py-1 text-[11px] font-medium transition-colors ${
                  filter === tab.id
                    ? "bg-[#1E273B] text-white"
                    : "text-[#6D778C] hover:text-[#CBD5E1]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Scrollable Skills List — Click Centers & Enlarges on Canvas */}
          <div className="flex-1 space-y-1 overflow-y-auto pb-4">
            {filteredNodes.length === 0 ? (
              <p className="px-2 py-6 text-center text-[12px] text-[#5E687D]">
                No matching skills in this view.
              </p>
            ) : (
              filteredNodes.map((node) => {
                const ev = evaluation.evaluations[node.id];
                const st = ev?.computedState ?? "locked";
                const isSelected = node.id === selectedNodeId;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onMouseEnter={() => setHoveredNode(node.id)}
                    onMouseLeave={() => setHoveredNode(null)}
                    onClick={() => {
                      requestLocateOnCanvas(node.id);
                      if (typeof window !== "undefined" && window.innerWidth < 768) {
                        setSidebarOpen(false);
                      }
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-all ${
                      isSelected
                        ? "border-[#60A5FA]/60 bg-[#172236] text-white shadow-sm"
                        : "border-transparent text-[#CBD5E1] hover:bg-[#131926] hover:text-white"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-full ${STATE_DOT[st]}`}
                      >
                        {st === "completed" && (
                          <Check className="h-2 w-2 text-[#05070B] stroke-[3]" />
                        )}
                        {st === "locked" && <Lock className="h-2 w-2 text-[#5D677B]" />}
                      </span>
                      <span className="truncate text-[12.5px]">{node.title}</span>
                    </span>

                    {ev?.progressLabel && (
                      <span className="font-mono-tabular shrink-0 text-[10.5px] text-[#7D899E]">
                        {ev.progressLabel}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
