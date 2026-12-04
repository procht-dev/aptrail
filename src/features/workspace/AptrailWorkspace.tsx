"use client";

import { SkillTreeCanvas } from "@/features/canvas/SkillTreeCanvas";
import { CommandMenu } from "@/features/command-palette/CommandMenu";
import { NodeInspector } from "@/features/inspector/NodeInspector";
import { ActiveQuestsView } from "@/features/quests/ActiveQuestsView";
import { SettingsPlaceholderView } from "@/features/settings/SettingsPlaceholderView";
import { NewGoalModal } from "@/features/sidebar/NewGoalModal";
import { SkillsSidebar } from "@/features/sidebar/SkillsSidebar";
import { flushPendingPersistence, useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { useCallback, useEffect } from "react";
import { ConfirmDialog } from "./ConfirmDialog";
import { TrailLauncherModal } from "./TrailLauncherModal";
import { WorkspaceHeader } from "./WorkspaceHeader";

export function AptrailWorkspace() {
  const isHydrated = useBoardStore((s) => s.isHydrated);
  const hydrate = useBoardStore((s) => s.hydrate);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const nodes = useBoardStore((s) => s.nodes);
  const edges = useBoardStore((s) => s.edges);
  const exportActiveBoardJson = useBoardStore((s) => s.exportActiveBoardJson);
  const toggleNodeCompletion = useBoardStore((s) => s.toggleNodeCompletion);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);

  const activeView = useUiStore((s) => s.activeView);
  const setActiveView = useUiStore((s) => s.setActiveView);
  const hydrateTheme = useUiStore((s) => s.hydrateTheme);
  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const selectNode = useUiStore((s) => s.selectNode);
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const setInspectorOpen = useUiStore((s) => s.setInspectorOpen);
  const isEditMode = useUiStore((s) => s.isEditMode);
  const isNewGoalModalOpen = useUiStore((s) => s.isNewGoalModalOpen);
  const setNewGoalModalOpen = useUiStore((s) => s.setNewGoalModalOpen);
  const isCommandOpen = useUiStore((s) => s.isCommandOpen);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const isLauncherOpen = useUiStore((s) => s.isLauncherOpen);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const confirmDialog = useUiStore((s) => s.confirmDialog);
  const closeConfirm = useUiStore((s) => s.closeConfirm);
  const storageError = useUiStore((s) => s.storageError);
  const clearStorageError = useUiStore((s) => s.clearStorageError);
  const requestLocateOnCanvas = useUiStore((s) => s.requestLocateOnCanvas);

  useEffect(() => {
    hydrateTheme();
    void hydrate();

    const handleFlush = () => {
      void flushPendingPersistence();
    };
    window.addEventListener("pagehide", handleFlush);
    window.addEventListener("beforeunload", handleFlush);
    return () => {
      window.removeEventListener("pagehide", handleFlush);
      window.removeEventListener("beforeunload", handleFlush);
      void flushPendingPersistence();
    };
  }, [hydrate, hydrateTheme]);

  const handleExportJson = useCallback(() => {
    const json = exportActiveBoardJson(true);
    if (!json || !activeBoard) return;
    const slug = activeBoard.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug || "trail"}.aptrail.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [exportActiveBoardJson, activeBoard]);

  // Global Keyboard Ergonomics + Smooth Centering DAG Traversal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(!isCommandOpen);
        return;
      }

      if (e.key === "Escape") {
        if (confirmDialog) {
          closeConfirm();
          return;
        }
        if (isCommandOpen) {
          setCommandOpen(false);
          return;
        }
        if (isNewGoalModalOpen) {
          setNewGoalModalOpen(false);
          return;
        }
        if (isLauncherOpen) {
          setLauncherOpen(false);
          return;
        }
        if (isInspectorOpen) {
          setInspectorOpen(false);
          return;
        }
        if (selectedNodeId) {
          selectNode(null);
          return;
        }
      }

      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        targetEl?.isContentEditable
      ) {
        return;
      }

      const anyModalOpen =
        Boolean(confirmDialog) || isCommandOpen || isNewGoalModalOpen || isLauncherOpen;
      if (anyModalOpen) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "1") {
        e.preventDefault();
        setActiveView("canvas");
      } else if (key === "2") {
        e.preventDefault();
        setActiveView("quests");
      } else if ((key === "e" || key === "i") && selectedNodeId && isEditMode) {
        e.preventDefault();
        setInspectorOpen(!isInspectorOpen);
      } else if (key === "x" && selectedNodeId) {
        e.preventDefault();
        toggleNodeCompletion(selectedNodeId);
      } else if (
        selectedNodeId &&
        (e.key === "ArrowDown" ||
          e.key === "ArrowUp" ||
          e.key === "ArrowLeft" ||
          e.key === "ArrowRight")
      ) {
        const current = nodes.find((n) => n.id === selectedNodeId);
        if (!current) return;

        if (e.key === "ArrowDown") {
          const children = edges
            .filter((ed) => ed.sourceNodeId === current.id)
            .map((ed) => nodes.find((n) => n.id === ed.targetNodeId))
            .filter((n): n is NonNullable<typeof n> => Boolean(n))
            .sort((a, b) => a.positionX - b.positionX);
          if (children[0]) {
            e.preventDefault();
            requestLocateOnCanvas(children[0].id);
          }
        } else if (e.key === "ArrowUp") {
          const parents = edges
            .filter((ed) => ed.targetNodeId === current.id)
            .map((ed) => nodes.find((n) => n.id === ed.sourceNodeId))
            .filter((n): n is NonNullable<typeof n> => Boolean(n))
            .sort((a, b) => a.positionX - b.positionX);
          if (parents[0]) {
            e.preventDefault();
            requestLocateOnCanvas(parents[0].id);
          }
        } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          const dir = e.key === "ArrowRight" ? 1 : -1;
          const sameRankCandidates = nodes
            .filter(
              (n) =>
                n.id !== current.id &&
                Math.abs(n.positionY - current.positionY) < 130 &&
                (dir > 0 ? n.positionX > current.positionX : n.positionX < current.positionX),
            )
            .sort((a, b) => (dir > 0 ? a.positionX - b.positionX : b.positionX - a.positionX));
          if (sameRankCandidates[0]) {
            e.preventDefault();
            requestLocateOnCanvas(sameRankCandidates[0].id);
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isCommandOpen,
    setCommandOpen,
    isEditMode,
    isNewGoalModalOpen,
    setNewGoalModalOpen,
    isLauncherOpen,
    setLauncherOpen,
    confirmDialog,
    closeConfirm,
    isInspectorOpen,
    setInspectorOpen,
    selectedNodeId,
    selectNode,
    setActiveView,
    toggleNodeCompletion,
    undo,
    redo,
    nodes,
    edges,
    requestLocateOnCanvas,
  ]);

  if (!isHydrated) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-canvas text-[13px] font-medium text-muted">
        Loading workspace...
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink transition-colors duration-200">
      <WorkspaceHeader onExportJson={handleExportJson} />

      {storageError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-red-500/20 bg-red-50 px-4 py-2 text-xs font-medium text-red-700 dark:border-red-400/20 dark:bg-red-950/50 dark:text-red-300"
        >
          <span className="truncate">{storageError}</span>
          <button
            type="button"
            onClick={clearStorageError}
            className="btn-press shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold hover:bg-red-100 dark:hover:bg-red-900/50"
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <SkillsSidebar />
        <div
          key={activeBoard?.id ?? "none"}
          className={
            activeView === "canvas"
              ? "relative flex min-h-0 min-w-0 flex-1 overflow-hidden"
              : "hidden"
          }
        >
          <SkillTreeCanvas />
        </div>
        {activeView === "quests" && (
          <div className="animate-view-enter relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <ActiveQuestsView />
          </div>
        )}
        {activeView === "settings" && (
          <div className="animate-view-enter relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <SettingsPlaceholderView />
          </div>
        )}
        <NodeInspector />
      </main>

      <NewGoalModal />
      <CommandMenu onExportJson={handleExportJson} />
      <TrailLauncherModal />
      <ConfirmDialog />
    </div>
  );
}
