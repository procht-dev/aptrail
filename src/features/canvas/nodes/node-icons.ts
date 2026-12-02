import {
  BookOpen,
  Code2,
  Compass,
  Cpu,
  Diamond,
  Dumbbell,
  Flame,
  Heart,
  Layers,
  type LucideIcon,
  Music,
  Palette,
  Star,
  Target,
  Trophy,
  Wrench,
  Zap,
} from "lucide-react";

export interface NodeIconOption {
  id: string;
  label: string;
  Icon: LucideIcon;
}

export const NODE_ICON_OPTIONS: NodeIconOption[] = [
  { id: "compass", label: "Compass", Icon: Compass },
  { id: "layers", label: "Layers", Icon: Layers },
  { id: "diamond", label: "Diamond", Icon: Diamond },
  { id: "target", label: "Target", Icon: Target },
  { id: "star", label: "Star", Icon: Star },
  { id: "flame", label: "Flame", Icon: Flame },
  { id: "zap", label: "Bolt", Icon: Zap },
  { id: "trophy", label: "Trophy", Icon: Trophy },
  { id: "book", label: "Book", Icon: BookOpen },
  { id: "code", label: "Code", Icon: Code2 },
  { id: "cpu", label: "Hardware", Icon: Cpu },
  { id: "wrench", label: "Build", Icon: Wrench },
  { id: "dumbbell", label: "Fitness", Icon: Dumbbell },
  { id: "palette", label: "Art", Icon: Palette },
  { id: "music", label: "Music", Icon: Music },
  { id: "heart", label: "Health", Icon: Heart },
];

const ICON_MAP = new Map<string, LucideIcon>(NODE_ICON_OPTIONS.map((o) => [o.id, o.Icon]));

export function getNodeIconComponent(iconName?: string | null): LucideIcon | null {
  if (!iconName) return null;
  return ICON_MAP.get(iconName) ?? null;
}
