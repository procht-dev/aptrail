"use client";

import type { LayoutDirection } from "@/core/dag/types";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  ArrowDownUp,
  ArrowLeftRight,
  Crosshair,
  Eye,
  GitBranchPlus,
  Magnet,
  Maximize2,
  Moon,
  MousePointerClick,
  Orbit,
  Pencil,
  Plus,
  Redo2,
  Sun,
  Undo2,
} from "lucide-react";

interface CanvasDockProps {
  onFitView: () => void;
}

const NEXT_DIRECTION: Record<LayoutDirection, LayoutDirection> = {
  RADIAL: "TB",
  TB: "LR",
  LR: "RADIAL",
};

const DIRECTION_LABELS: Record<LayoutDirection, string> = {
  RADIAL: "Outward Radial",
  TB: "Top-to-Bottom",
  LR: "Left-to-Right",
};

export function CanvasDock({ onFitView }: CanvasDockProps) {
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const addStandaloneNode = useBoardStore((s) => s.addStandaloneNode);
  const spawnChildNode = useBoardStore((s) => s.spawnChildNode);
  const runAutoLayout = useBoardStore((s) => s.runAutoLayout);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const canUndo = useBoardStore((s) => s.undoStack.length > 0);
  const canRedo = useBoardStore((s) => s.redoStack.length > 0);

  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const isEditMode = useUiStore((s) => s.isEditMode);
  const toggleEditMode = useUiStore((s) => s.toggleEditMode);
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const toggleSnapToGrid = useUiStore((s) => s.toggleSnapToGrid);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const doubleClickToProgress = useUiStore((s) => s.doubleClickToProgress);
  const toggleDoubleClickToProgress = useUiStore((s) => s.toggleDoubleClickToProgress);
  const autoCenterOnHover = useUiStore((s) => s.autoCenterOnHover);
  const toggleAutoCenterOnHover = useUiStore((s) => s.toggleAutoCenterOnHover);
  const requestLocateOnCanvas = useUiStore((s) => s.requestLocateOnCanvas);

  const layoutDirection: LayoutDirection = activeBoard?.layoutDirection ?? "RADIAL";

  const handleToggleDirection = async () => {
    const nextDir = NEXT_DIRECTION[layoutDirection] ?? "RADIAL";
    await runAutoLayout(nextDir);
    requestAnimationFrame(() => onFitView());
  };

  return (
    <div className="animate-dock-enter pointer-events-auto absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-[#393E46]/12 bg-white/92 px-2 py-1.5 shadow-[0_10px_30px_rgba(57,62,70,0.10),0_2px_6px_rgba(57,62,70,0.05)] backdrop-blur-md dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]/92 dark:shadow-[0_14px_38px_rgba(0,0,0,0.48),0_2px_8px_rgba(0,0,0,0.3)]">
      {/* View / Edit Mode Toggle */}
      <button
        type="button"
        onClick={toggleEditMode}
        title={
          isEditMode
            ? "Switch to View-only mode"
            : "Enable Edit mode (add/connect/edit nodes)"
        }
        className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium ${
          isEditMode
            ? "bg-[#393E46] text-[#F7F7F7] shadow-sm dark:bg-[#EEEEEE] dark:text-[#22252A]"
            : "bg-[#EEEEEE] text-[#393E46] hover:bg-[#E4E4E4] dark:bg-[#22252A] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
        }`}
      >
        {isEditMode ? (
          <>
            <Pencil className="h-3.5 w-3.5" />
            <span>Editing</span>
          </>
        ) : (
          <>
            <Eye className="h-3.5 w-3.5 text-[#929AAB]" />
            <span>Viewing</span>
          </>
        )}
      </button>

      <div className="mx-1 h-4 w-[1px] bg-[#393E46]/12 dark:bg-[#F7F7F7]/12" />

      {isEditMode ? (
        <>
          <button
            type="button"
            onClick={() => {
              const id = addStandaloneNode({ title: "New node" });
              if (id) requestLocateOnCanvas(id, true);
            }}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
            title="Add a standalone node on the canvas"
          >
            <Plus className="h-3.5 w-3.5 text-[#929AAB]" />
            <span>Node</span>
          </button>

          <button
            type="button"
            disabled={!selectedNodeId}
            onClick={() => {
              if (selectedNodeId) {
                const childId = spawnChildNode(selectedNodeId);
                if (childId) requestLocateOnCanvas(childId, true);
              }
            }}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-[#393E46] hover:bg-[#EEEEEE] disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
            title="Branch child node from selected node (C)"
          >
            <GitBranchPlus className="h-3.5 w-3.5 text-[#929AAB]" />
            <span className="hidden sm:inline">Branch</span>
            <kbd className="font-mono-tabular hidden rounded border border-[#393E46]/12 bg-[#F7F7F7] px-1 text-[10px] text-[#929AAB] dark:border-[#F7F7F7]/12 dark:bg-[#22252A] sm:inline">
              C
            </kbd>
          </button>

          <button
            type="button"
            onClick={toggleSnapToGrid}
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium ${
              snapToGrid
                ? "bg-[#EEEEEE] text-[#393E46] dark:bg-[#393E46] dark:text-[#F7F7F7]"
                : "text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
            }`}
            title="Snap nodes to the background grid while dragging"
          >
            <Magnet className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Snap</span>
          </button>

          <div className="mx-1 h-4 w-[1px] bg-[#393E46]/12 dark:bg-[#F7F7F7]/12" />
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={toggleDoubleClickToProgress}
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium ${
              doubleClickToProgress
                ? "bg-[#EEEEEE] text-[#393E46] dark:bg-[#393E46] dark:text-[#F7F7F7]"
                : "text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
            }`}
            title="Double-click a node to mark complete or +1 counter"
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">2×Click complete</span>
          </button>

          <div className="mx-1 h-4 w-[1px] bg-[#393E46]/12 dark:bg-[#F7F7F7]/12" />
        </>
      )}

      <button
        type="button"
        onClick={handleToggleDirection}
        className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-[12px] font-medium text-[#393E46] hover:bg-[#EEEEEE] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
        title={`Switch flow direction (currently ${DIRECTION_LABELS[layoutDirection]})`}
      >
        {layoutDirection === "RADIAL" ? (
          <Orbit className="h-3.5 w-3.5 text-[#393E46] dark:text-[#F7F7F7]" />
        ) : layoutDirection === "TB" ? (
          <ArrowDownUp className="h-3.5 w-3.5 text-[#929AAB]" />
        ) : (
          <ArrowLeftRight className="h-3.5 w-3.5 text-[#929AAB]" />
        )}
        <span className="font-mono-tabular text-[11px] text-[#929AAB]">{layoutDirection}</span>
      </button>

      <button
        type="button"
        onClick={toggleAutoCenterOnHover}
        className={`hidden items-center gap-1 rounded-xl px-2.5 py-1.5 text-[12px] font-medium md:flex ${
          autoCenterOnHover
            ? "bg-[#EEEEEE] text-[#393E46] dark:bg-[#393E46] dark:text-[#F7F7F7]"
            : "text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
        }`}
        title="Center node automatically when hovered"
      >
        <Crosshair className="h-3.5 w-3.5" />
        <span className="text-[11.5px]">Hover focus</span>
      </button>

      <button
        type="button"
        onClick={onFitView}
        className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-[12px] text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
        title="Fit entire trail to view (F)"
      >
        <Maximize2 className="h-3.5 w-3.5" />
      </button>

      {isEditMode && (
        <>
          <div className="mx-1 h-4 w-[1px] bg-[#393E46]/12 dark:bg-[#F7F7F7]/12" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            className="rounded-xl p-1.5 text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] disabled:cursor-not-allowed disabled:opacity-35 dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            className="rounded-xl p-1.5 text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] disabled:cursor-not-allowed disabled:opacity-35 dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      <div className="mx-1 h-4 w-[1px] bg-[#393E46]/12 dark:bg-[#F7F7F7]/12" />

      <button
        type="button"
        onClick={toggleTheme}
        className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-[12px] text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
        title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      >
        {theme === "dark" ? (
          <Sun className="h-3.5 w-3.5 text-[#F7F7F7]" />
        ) : (
          <Moon className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}
