"use client";

import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  Crosshair,
  Eye,
  Magnet,
  Maximize2,
  Moon,
  MousePointerClick,
  Pencil,
  Plus,
  Redo2,
  Sun,
  Type,
  Undo2,
} from "lucide-react";

interface CanvasDockProps {
  onFitView: () => void;
  onAddTextBox?: () => void;
}

export function CanvasDock({ onFitView, onAddTextBox }: CanvasDockProps) {
  const addStandaloneNode = useBoardStore((s) => s.addStandaloneNode);
  const addTextBox = useBoardStore((s) => s.addTextBox);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const canUndo = useBoardStore((s) => s.undoStack.length > 0);
  const canRedo = useBoardStore((s) => s.redoStack.length > 0);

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
  const setEditingTextBoxId = useUiStore((s) => s.setEditingTextBoxId);

  return (
    <div className="animate-dock-enter pointer-events-auto absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-ink/12 bg-card/92 px-2 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.12)] backdrop-blur-md dark:bg-panel/92 dark:shadow-[0_14px_38px_rgba(0,0,0,0.48)]">
      {/* View / Edit Mode Toggle */}
      <button
        type="button"
        onClick={toggleEditMode}
        aria-pressed={isEditMode}
        aria-label={isEditMode ? "Switch to View-only mode" : "Enable Edit mode"}
        title={
          isEditMode ? "Switch to View-only mode" : "Enable Edit mode (add/connect/edit nodes)"
        }
        className={`btn-press flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
          isEditMode
            ? "bg-contrast text-on-contrast shadow-sm"
            : "bg-panel text-ink hover:bg-hover dark:bg-canvas"
        }`}
      >
        {isEditMode ? (
          <>
            <Pencil className="h-3.5 w-3.5" />
            <span>Editing</span>
          </>
        ) : (
          <>
            <Eye className="h-3.5 w-3.5 text-muted" />
            <span>Viewing</span>
          </>
        )}
      </button>

      <div className="mx-1 h-4 w-[1px] bg-ink/12" />

      {isEditMode ? (
        <>
          <button
            type="button"
            onClick={() => {
              const id = addStandaloneNode({ title: "New node" });
              if (id) requestLocateOnCanvas(id, true);
            }}
            className="btn-press flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-hover"
            title="Add a standalone node on the canvas"
          >
            <Plus className="h-3.5 w-3.5 text-muted" />
            <span>Node</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onAddTextBox) {
                onAddTextBox();
              } else {
                const id = addTextBox();
                if (id) setEditingTextBoxId(id);
              }
            }}
            className="btn-press flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-hover"
            title="Add a text box on the canvas"
          >
            <Type className="h-3.5 w-3.5 text-muted" />
            <span>Text</span>
          </button>

          <button
            type="button"
            onClick={toggleSnapToGrid}
            aria-pressed={snapToGrid}
            aria-label="Toggle grid snapping"
            className={`btn-press flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
              snapToGrid ? "bg-hover text-ink" : "text-muted hover:bg-hover hover:text-ink"
            }`}
            title="Snap nodes to the background grid while dragging"
          >
            <Magnet className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Snap</span>
          </button>

          <div className="mx-1 h-4 w-[1px] bg-ink/12" />
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={toggleDoubleClickToProgress}
            aria-pressed={doubleClickToProgress}
            aria-label="Toggle double-click to complete node"
            className={`btn-press flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
              doubleClickToProgress
                ? "bg-hover text-ink"
                : "text-muted hover:bg-hover hover:text-ink"
            }`}
            title="Double-click a node to mark complete or +1 counter"
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">2×Click complete</span>
          </button>

          <div className="mx-1 h-4 w-[1px] bg-ink/12" />
        </>
      )}

      <button
        type="button"
        onClick={toggleAutoCenterOnHover}
        aria-pressed={autoCenterOnHover}
        aria-label="Toggle auto-center on node hover"
        className={`btn-press hidden items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium md:flex ${
          autoCenterOnHover ? "bg-hover text-ink" : "text-muted hover:bg-hover hover:text-ink"
        }`}
        title="Center node automatically when hovered"
      >
        <Crosshair className="h-3.5 w-3.5" />
        <span>Hover focus</span>
      </button>

      <button
        type="button"
        onClick={onFitView}
        aria-label="Fit map to view"
        className="btn-press flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs text-muted hover:bg-hover hover:text-ink"
        title="Fit entire map to view (F)"
      >
        <Maximize2 className="h-3.5 w-3.5" />
      </button>

      {isEditMode && (
        <>
          <div className="mx-1 h-4 w-[1px] bg-ink/12" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            aria-label="Undo"
            className="btn-press rounded-xl p-1.5 text-muted hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            aria-label="Redo"
            className="btn-press rounded-xl p-1.5 text-muted hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      <div className="mx-1 h-4 w-[1px] bg-ink/12" />

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        className="btn-press flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs text-muted hover:bg-hover hover:text-ink"
        title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      >
        {theme === "dark" ? (
          <Sun className="h-3.5 w-3.5 text-ink" />
        ) : (
          <Moon className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}
