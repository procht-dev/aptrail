import { create } from "zustand";

export type ActiveViewMode = "canvas" | "quests" | "settings";
export type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "aptrail-theme";

function applyThemeToDocument(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === "dark" ? "#22252A" : "#F7F7F7");
  }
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
  isNewGoalModalOpen: boolean;
  isEditMode: boolean;
  snapToGrid: boolean;
  doubleClickToProgress: boolean;
  autoCenterOnHover: boolean;
  isLauncherOpen: boolean;
  isCommandOpen: boolean;
  focusCanvasRequest: { nodeId: string; nonce: number } | null;
  rejectedCycleFeedback: RejectedCycleFeedback | null;
  confirmDialog: ConfirmDialogRequest | null;
  plusDragSession: PlusDragSession | null;
  editingTextBoxId: string | null;
  storageError: string | null;

  setActiveView: (view: ActiveViewMode) => void;
  hydrateTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  selectNode: (nodeId: string | null, options?: { openInspector?: boolean }) => void;
  setHoveredNode: (nodeId: string | null) => void;
  setInspectorOpen: (open: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setNewGoalModalOpen: (open: boolean) => void;
  setEditMode: (edit: boolean) => void;
  toggleEditMode: () => void;
  toggleSnapToGrid: () => void;
  toggleDoubleClickToProgress: () => void;
  toggleAutoCenterOnHover: () => void;
  setLauncherOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  requestLocateOnCanvas: (nodeId: string, openInspector?: boolean) => void;
  flashCycleRejection: (message: string, cycleNodeIds: string[]) => void;
  clearCycleRejection: () => void;
  requestConfirm: (req: ConfirmDialogRequest) => void;
  closeConfirm: () => void;
  startPlusDrag: (session: PlusDragSession) => void;
  clearPlusDrag: () => void;
  setEditingTextBoxId: (id: string | null) => void;
  setStorageError: (message: string | null) => void;
  clearStorageError: () => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  activeView: "canvas",
  theme: "light",
  selectedNodeId: null,
  hoveredNodeId: null,
  isInspectorOpen: false,
  isSidebarOpen: true,
  isNewGoalModalOpen: false,
  isEditMode: false,
  snapToGrid: true,
  doubleClickToProgress: true,
  autoCenterOnHover: true,
  isLauncherOpen: false,
  isCommandOpen: false,
  focusCanvasRequest: null,
  rejectedCycleFeedback: null,
  confirmDialog: null,
  plusDragSession: null,
  editingTextBoxId: null,
  storageError: null,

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

  setNewGoalModalOpen: (open) => set({ isNewGoalModalOpen: open }),

  setEditMode: (edit) =>
    set((s) => ({
      isEditMode: edit,
      isInspectorOpen: edit ? s.isInspectorOpen : false,
      editingTextBoxId: edit ? s.editingTextBoxId : null,
    })),

  toggleEditMode: () =>
    set((s) => ({
      isEditMode: !s.isEditMode,
      isInspectorOpen: !s.isEditMode ? s.isInspectorOpen : false,
      editingTextBoxId: !s.isEditMode ? s.editingTextBoxId : null,
    })),

  toggleSnapToGrid: () => set((s) => ({ snapToGrid: !s.snapToGrid })),

  toggleDoubleClickToProgress: () =>
    set((s) => ({ doubleClickToProgress: !s.doubleClickToProgress })),

  toggleAutoCenterOnHover: () => set((s) => ({ autoCenterOnHover: !s.autoCenterOnHover })),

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

  setEditingTextBoxId: (id) => set({ editingTextBoxId: id }),

  setStorageError: (message) => set({ storageError: message }),

  clearStorageError: () => set({ storageError: null }),
}));
