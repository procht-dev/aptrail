import { create } from "zustand";

export type ActiveViewMode = "canvas" | "quests";
export type ZoomTier = "macro" | "standard" | "detail";
export type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "aptrail-theme";

function applyThemeToDocument(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.setAttribute("data-theme", theme);
}

interface RejectedCycleFeedback {
  message: string;
  cycleNodeIds: string[];
  timestamp: number;
}

export interface ConfirmDialogRequest {
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

export interface PlusDragSession {
  sourceNodeId: string;
  angleRad: number;
  startClientX: number;
  startClientY: number;
}

interface UiState {
  activeView: ActiveViewMode;
  theme: ThemeMode;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  isInspectorOpen: boolean;
  isSidebarOpen: boolean;
  isAddSkillModalOpen: boolean;
  isNewGoalModalOpen: boolean;
  isEditMode: boolean;
  snapToGrid: boolean;
  doubleClickToProgress: boolean;
  autoCenterOnHover: boolean;
  zoomTier: ZoomTier;
  isLauncherOpen: boolean;
  isCommandOpen: boolean;
  focusCanvasRequest: { nodeId: string; nonce: number } | null;
  rejectedCycleFeedback: RejectedCycleFeedback | null;
  confirmDialog: ConfirmDialogRequest | null;
  plusDragSession: PlusDragSession | null;

  setActiveView: (view: ActiveViewMode) => void;
  hydrateTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  selectNode: (nodeId: string | null, options?: { openInspector?: boolean }) => void;
  setHoveredNode: (nodeId: string | null) => void;
  setInspectorOpen: (open: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setAddSkillModalOpen: (open: boolean) => void;
  setNewGoalModalOpen: (open: boolean) => void;
  setEditMode: (edit: boolean) => void;
  toggleEditMode: () => void;
  toggleSnapToGrid: () => void;
  toggleDoubleClickToProgress: () => void;
  toggleAutoCenterOnHover: () => void;
  setZoomFromViewportScale: (zoom: number) => void;
  setLauncherOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  requestLocateOnCanvas: (nodeId: string, openInspector?: boolean) => void;
  flashCycleRejection: (message: string, cycleNodeIds: string[]) => void;
  clearCycleRejection: () => void;
  requestConfirm: (req: ConfirmDialogRequest) => void;
  closeConfirm: () => void;
  startPlusDrag: (session: PlusDragSession) => void;
  clearPlusDrag: () => void;
}

export function quantizeZoomTier(zoom: number): ZoomTier {
  if (zoom < 0.45) return "macro";
  if (zoom > 1.15) return "detail";
  return "standard";
}

export const useUiStore = create<UiState>((set, get) => ({
  activeView: "canvas",
  theme: "light",
  selectedNodeId: null,
  hoveredNodeId: null,
  isInspectorOpen: false,
  isSidebarOpen: true,
  isAddSkillModalOpen: false,
  isNewGoalModalOpen: false,
  isEditMode: false,
  snapToGrid: true,
  doubleClickToProgress: true,
  autoCenterOnHover: true,
  zoomTier: "standard",
  isLauncherOpen: false,
  isCommandOpen: false,
  focusCanvasRequest: null,
  rejectedCycleFeedback: null,
  confirmDialog: null,
  plusDragSession: null,

  setActiveView: (view) => set({ activeView: view }),

  hydrateTheme: () => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    const resolved: ThemeMode = saved === "dark" ? "dark" : "light";
    applyThemeToDocument(resolved);
    set({ theme: resolved });
  },

  setTheme: (theme) => {
    applyThemeToDocument(theme);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
    set({ theme });
  },

  toggleTheme: () => {
    const next: ThemeMode = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },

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

  setNewGoalModalOpen: (open) => set({ isNewGoalModalOpen: open }),

  setEditMode: (edit) =>
    set((s) => ({
      isEditMode: edit,
      isInspectorOpen: edit ? s.isInspectorOpen : false,
    })),

  toggleEditMode: () =>
    set((s) => ({
      isEditMode: !s.isEditMode,
      isInspectorOpen: !s.isEditMode ? s.isInspectorOpen : false,
    })),

  toggleSnapToGrid: () => set((s) => ({ snapToGrid: !s.snapToGrid })),

  toggleDoubleClickToProgress: () =>
    set((s) => ({ doubleClickToProgress: !s.doubleClickToProgress })),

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

  requestConfirm: (req) => set({ confirmDialog: req }),

  closeConfirm: () => set({ confirmDialog: null }),

  startPlusDrag: (session) => set({ plusDragSession: session }),

  clearPlusDrag: () => set({ plusDragSession: null }),
}));
