export type NodeType = "root" | "domain" | "skill" | "milestone";

export type UnlockMode = "ALL" | "ANY" | "THRESHOLD";

export type ManualStatus = "idle" | "in_progress" | "completed" | "mastered";

export type ComputedState = "locked" | "available" | "in_progress" | "completed" | "mastered";

export type EdgeKind = "prerequisite" | "synergy";

export type LayoutDirection = "TB" | "LR" | "RADIAL" | "CUSTOM";

export interface ChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

export type MetricConfig =
  | {
      kind: "boolean";
    }
  | {
      kind: "numeric";
      current: number;
      target: number;
      unit: string;
    }
  | {
      kind: "checklist";
      items: ChecklistItem[];
    };

export interface ResourceLink {
  id: string;
  title: string;
  url: string;
}

export type TextBoxFontSize = "sm" | "md" | "lg";

export interface TrailTextBox {
  id: string;
  text: string;
  positionX: number;
  positionY: number;
  width: number;
  height?: number;
  fontSize?: TextBoxFontSize;
  updatedAt: string;
}

export interface TrailBoard {
  id: string;
  title: string;
  description: string;
  icon: string;
  layoutDirection: LayoutDirection;
  customPositions?: Record<string, { x: number; y: number }>;
  textBoxes?: TrailTextBox[];
  viewport: {
    x: number;
    y: number;
    zoom: number;
  };
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
  deletedAt: string | null;
}

export interface TrailNode {
  id: string;
  boardId: string;
  type: NodeType;
  customLabel?: string;
  title: string;
  summary: string;
  notesMd: string;
  iconName?: string | null;
  iconImageUrl?: string | null;
  imageUrl?: string | null;
  showImageAsNode?: boolean;
  imageSize?: number;
  nodeSize?: number;
  positionX: number;
  positionY: number;
  unlockMode: UnlockMode;
  unlockThreshold: number;
  manualStatus: ManualStatus;
  forceUnlocked: boolean;
  metricConfig: MetricConfig;
  resources: ResourceLink[];
  xpWeight: number;
  completedAt: string | null;
  updatedAt: string;
  deletedAt: string | null;
}

export interface TrailEdge {
  id: string;
  boardId: string;
  sourceNodeId: string;
  targetNodeId: string;
  edgeKind: EdgeKind;
  label: string | null;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ProgressLog {
  id: string;
  boardId: string;
  nodeId: string;
  action: "status_change" | "metric_delta" | "checklist_toggle";
  deltaValue: number | null;
  note: string | null;
  loggedAt: string;
}

export interface NodeEvaluation {
  nodeId: string;
  computedState: ComputedState;
  isTopologicallyUnlocked: boolean;
  /** True when topologically locked, yet the user previously recorded progress on this node */
  isPausedWithProgress: boolean;
  satisfiedPrereqCount: number;
  totalPrereqCount: number;
  requiredPrereqCount: number;
  progressFraction: number;
  progressLabel: string | null;
}

export interface GraphEvaluationResult {
  isValidDag: boolean;
  cycleNodeIds: string[];
  topologicalOrder: string[];
  evaluations: Record<string, NodeEvaluation>;
  newlyUnlockedNodeIds: string[];
  newlyUnlockedEdgeIds: string[];
  illuminatedEdgeIds: string[];
  completionPercentage: number;
  completedCount: number;
  totalActiveCount: number;
}

export type EdgeValidationResult =
  | {
      allowed: true;
    }
  | {
      allowed: false;
      reason: "self_loop" | "missing_node" | "duplicate_edge" | "cycle";
      cyclePath?: string[];
    };
