"use client";

import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  ArrowDownUp,
  ArrowLeftRight,
  Crosshair,
  GitBranchPlus,
  Maximize2,
  Plus,
  Redo2,
  Sparkles,
  Undo2,
} from "lucide-react";

interface CanvasDockProps {
  onFitView: () => void;
}

export function CanvasDock({ onFitView }: CanvasDockProps) {
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const spawnChildNode = useBoardStore((s) => s.spawnChildNode);
  const runAutoLayout = useBoardStore((s) => s.runAutoLayout);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const canUndo = useBoardStore((s) => s.undoStack.length > 0);
  const canRedo = useBoardStore((s) => s.redoStack.length > 0);

  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const setAddSkillModalOpen = useUiStore((s) => s.setAddSkillModalOpen);
  const autoCenterOnHover = useUiStore((s) => s.autoCenterOnHover);
  const toggleAutoCenterOnHover = useUiStore((s) => s.toggleAutoCenterOnHover);

  const layoutDirection = activeBoard?.layoutDirection ?? "TB";

  const handleTidy = async () => {
    await runAutoLayout();
    requestAnimationFrame(() => onFitView());
  };

  const handleToggleDirection = async () => {
    const nextDir = layoutDirection === "TB" ? "LR" : "TB";
    await runAutoLayout(nextDir);
    requestAnimationFrame(() => onFitView());
  };

  return (
    <div className="pointer-events-auto absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-[#2B354B] bg-[#0C1018]/90 px-2 py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.75)] backdrop-blur-md">
      <button
        type="button"
        onClick={() => setAddSkillModalOpen(true)}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-[#ECEFF4] transition-colors hover:bg-[#1B2333]"
        title="Add a new skill milestone"
      >
        <Plus className="h-3.5 w-3.5 text-[#60A5FA]" />
        <span>Add skill</span>
      </button>

      <button
        type="button"
        disabled={!selectedNodeId}
        onClick={() => {
          if (selectedNodeId) spawnChildNode(selectedNodeId);
        }}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#C8D0DF] transition-colors hover:bg-[#1B2333] disabled:cursor-not-allowed disabled:opacity-40"
        title="Branch child skill from viewed node (C)"
      >
        <GitBranchPlus className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Branch</span>
        <kbd className="font-mono-tabular hidden rounded border border-[#2C3548] bg-[#090C12] px-1 text-[10px] text-[#7D8697] sm:inline">
          C
        </kbd>
      </button>

      <div className="mx-1 h-4 w-[1px] bg-[#242D40]" />

      <button
        type="button"
        onClick={handleTidy}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#C8D0DF] transition-colors hover:bg-[#1B2333]"
        title="Auto-arrange trail layout (L)"
      >
        <Sparkles className="h-3.5 w-3.5 text-[#93C5FD]" />
        <span>Tidy</span>
        <kbd className="font-mono-tabular hidden rounded border border-[#2C3548] bg-[#090C12] px-1 text-[10px] text-[#7D8697] sm:inline">
          L
        </kbd>
      </button>

      <button
        type="button"
        onClick={handleToggleDirection}
        className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] text-[#9BA4B5] transition-colors hover:bg-[#1B2333] hover:text-[#ECEFF4]"
        title={`Switch flow direction (currently ${layoutDirection === "TB" ? "Top-to-Bottom" : "Left-to-Right"})`}
      >
        {layoutDirection === "TB" ? (
          <ArrowDownUp className="h-3.5 w-3.5" />
        ) : (
          <ArrowLeftRight className="h-3.5 w-3.5" />
        )}
        <span className="font-mono-tabular text-[11px]">{layoutDirection}</span>
      </button>

      <button
        type="button"
        onClick={toggleAutoCenterOnHover}
        className={`hidden items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] transition-colors md:flex ${
          autoCenterOnHover
            ? "bg-[#3B82F6]/15 text-[#93C5FD]"
            : "text-[#7D8697] hover:bg-[#1B2333] hover:text-[#ECEFF4]"
        }`}
        title="Center node automatically when hovered"
      >
        <Crosshair className="h-3.5 w-3.5" />
        <span className="text-[11.5px]">Hover focus</span>
      </button>

      <button
        type="button"
        onClick={onFitView}
        className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] text-[#9BA4B5] transition-colors hover:bg-[#1B2333] hover:text-[#ECEFF4]"
        title="Fit entire trail to view (F)"
      >
        <Maximize2 className="h-3.5 w-3.5" />
      </button>

      <div className="mx-1 h-4 w-[1px] bg-[#242D40]" />

      <button
        type="button"
        disabled={!canUndo}
        onClick={undo}
        className="rounded-lg p-1.5 text-[#9BA4B5] transition-colors hover:bg-[#1B2333] hover:text-[#ECEFF4] disabled:cursor-not-allowed disabled:opacity-35"
        title="Undo (Ctrl+Z)"
      >
        <Undo2 className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        disabled={!canRedo}
        onClick={redo}
        className="rounded-lg p-1.5 text-[#9BA4B5] transition-colors hover:bg-[#1B2333] hover:text-[#ECEFF4] disabled:cursor-not-allowed disabled:opacity-35"
        title="Redo (Ctrl+Shift+Z)"
      >
        <Redo2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
