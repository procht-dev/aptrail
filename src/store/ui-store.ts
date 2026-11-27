import { create } from "zustand";

export type ActiveViewMode = "canvas" | "quests";
export type ZoomTier = "macro" | "standard" | "detail";

interface RejectedCycleFeedback {
  message: string;
  cycleNodeIds: string[];
  timestamp: number;
}

interface UiState {
  activeView: ActiveViewMode;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  isInspectorOpen: boolean;
  isSidebarOpen: boolean;
  isAddSkillModalOpen: boolean;
  autoCenterOnHover: boolean;
  zoomTier: ZoomTier;
  isLauncherOpen: boolean;
  isCommandOpen: boolean;
  focusCanvasRequest: { nodeId: string; nonce: number } | null;
  rejectedCycleFeedback: RejectedCycleFeedback | null;

  setActiveView: (view: ActiveViewMode) => void;
  selectNode: (nodeId: string | null, options?: { openInspector?: boolean }) => void;
  setHoveredNode: (nodeId: string | null) => void;
  setInspectorOpen: (open: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setAddSkillModalOpen: (open: boolean) => void;
  toggleAutoCenterOnHover: () => void;
  setZoomFromViewportScale: (zoom: number) => void;
  setLauncherOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  requestLocateOnCanvas: (nodeId: string, openInspector?: boolean) => void;
  flashCycleRejection: (message: string, cycleNodeIds: string[]) => void;
  clearCycleRejection: () => void;
}

export function quantizeZoomTier(zoom: number): ZoomTier {
  if (zoom < 0.45) return "macro";
  if (zoom > 1.15) return "detail";
  return "standard";
}

export const useUiStore = create<UiState>((set, get) => ({
  activeView: "canvas",
  selectedNodeId: null,
  hoveredNodeId: null,
  isInspectorOpen: false,
  isSidebarOpen: true,
  isAddSkillModalOpen: false,
  autoCenterOnHover: true,
  zoomTier: "standard",
  isLauncherOpen: false,
  isCommandOpen: false,
  focusCanvasRequest: null,
  rejectedCycleFeedback: null,

  setActiveView: (view) => set({ activeView: view }),

  selectNode: (nodeId, options) =>
    set((state) => ({
      selectedNodeId: nodeId,
      isInspectorOpen: nodeId === null ? false : (options?.openInspector ?? state.isInspectorOpen),
    })),

  setHoveredNode: (nodeId) => set({ hoveredNodeId: nodeId }),

  setInspectorOpen: (open) => set({ isInspectorOpen: open }),

  setSidebarOpen: (open) => set({ isSidebarOpen: open }),

  toggleSidebar: () => set((s) => ({ isSidebarOpen: !s.isSidebarOpen })),

  setAddSkillModalOpen: (open) => set({ isAddSkillModalOpen: open }),

  toggleAutoCenterOnHover: () => set((s) => ({ autoCenterOnHover: !s.autoCenterOnHover })),

  setZoomFromViewportScale: (zoom) => {
    const nextTier = quantizeZoomTier(zoom);
    if (nextTier !== get().zoomTier) {
      set({ zoomTier: nextTier });
    }
  },

  setLauncherOpen: (open) => set({ isLauncherOpen: open }),

  setCommandOpen: (open) => set({ isCommandOpen: open }),

  requestLocateOnCanvas: (nodeId, openInspector = false) =>
    set((state) => ({
      activeView: "canvas",
      selectedNodeId: nodeId,
      isInspectorOpen: openInspector ? true : state.isInspectorOpen,
      focusCanvasRequest: { nodeId, nonce: Date.now() },
    })),

  flashCycleRejection: (message, cycleNodeIds) => {
    const timestamp = Date.now();
    set({ rejectedCycleFeedback: { message, cycleNodeIds, timestamp } });
    setTimeout(() => {
      if (get().rejectedCycleFeedback?.timestamp === timestamp) {
        set({ rejectedCycleFeedback: null });
      }
    }, 2800);
  },

  clearCycleRejection: () => set({ rejectedCycleFeedback: null }),
}));
