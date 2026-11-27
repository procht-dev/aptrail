"use client";

import { SkillTreeCanvas } from "@/features/canvas/SkillTreeCanvas";
import { CommandMenu } from "@/features/command-palette/CommandMenu";
import { NodeInspector } from "@/features/inspector/NodeInspector";
import { ActiveQuestsView } from "@/features/quests/ActiveQuestsView";
import { AddSkillModal } from "@/features/sidebar/AddSkillModal";
import { SkillsSidebar } from "@/features/sidebar/SkillsSidebar";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { useCallback, useEffect } from "react";
import { TrailLauncherModal } from "./TrailLauncherModal";
import { WorkspaceHeader } from "./WorkspaceHeader";

export function AptrailWorkspace() {
  const isHydrated = useBoardStore((s) => s.isHydrated);
  const hydrate = useBoardStore((s) => s.hydrate);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const nodes = useBoardStore((s) => s.nodes);
  const edges = useBoardStore((s) => s.edges);
  const exportActiveBoardJson = useBoardStore((s) => s.exportActiveBoardJson);
  const spawnChildNode = useBoardStore((s) => s.spawnChildNode);
  const toggleNodeCompletion = useBoardStore((s) => s.toggleNodeCompletion);
  const runAutoLayout = useBoardStore((s) => s.runAutoLayout);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);

  const activeView = useUiStore((s) => s.activeView);
  const setActiveView = useUiStore((s) => s.setActiveView);
  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const selectNode = useUiStore((s) => s.selectNode);
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const setInspectorOpen = useUiStore((s) => s.setInspectorOpen);
  const isAddSkillModalOpen = useUiStore((s) => s.isAddSkillModalOpen);
  const setAddSkillModalOpen = useUiStore((s) => s.setAddSkillModalOpen);
  const isCommandOpen = useUiStore((s) => s.isCommandOpen);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const isLauncherOpen = useUiStore((s) => s.isLauncherOpen);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const requestLocateOnCanvas = useUiStore((s) => s.requestLocateOnCanvas);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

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
        if (isCommandOpen) {
          setCommandOpen(false);
          return;
        }
        if (isAddSkillModalOpen) {
          setAddSkillModalOpen(false);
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

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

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
      } else if ((key === "e" || key === "i") && selectedNodeId) {
        e.preventDefault();
        setInspectorOpen(!isInspectorOpen);
      } else if (key === "c" && selectedNodeId) {
        e.preventDefault();
        const childId = spawnChildNode(selectedNodeId);
        if (childId) requestLocateOnCanvas(childId, true);
      } else if (key === "x" && selectedNodeId) {
        e.preventDefault();
        toggleNodeCompletion(selectedNodeId);
      } else if (key === "l") {
        e.preventDefault();
        void runAutoLayout();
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
    isAddSkillModalOpen,
    setAddSkillModalOpen,
    isLauncherOpen,
    setLauncherOpen,
    isInspectorOpen,
    setInspectorOpen,
    selectedNodeId,
    selectNode,
    setActiveView,
    spawnChildNode,
    toggleNodeCompletion,
    runAutoLayout,
    undo,
    redo,
    nodes,
    edges,
    requestLocateOnCanvas,
  ]);

  if (!isHydrated) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#05070B] text-[13.5px] text-[#7D8697]">
        Initializing Great Sage skill matrix...
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#05070B]">
      <WorkspaceHeader onExportJson={handleExportJson} />

      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <SkillsSidebar />
        {activeView === "canvas" ? <SkillTreeCanvas /> : <ActiveQuestsView />}
        <NodeInspector />
      </main>

      <AddSkillModal />
      <CommandMenu onExportJson={handleExportJson} />
      <TrailLauncherModal />
    </div>
  );
}
