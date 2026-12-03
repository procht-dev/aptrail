import { z } from "zod";

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  completed: z.boolean().default(false),
});

export const MetricConfigSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("boolean"),
  }),
  z.object({
    kind: z.literal("numeric"),
    current: z.number().min(0).default(0),
    target: z.number().min(1),
    unit: z.string().default(""),
  }),
  z.object({
    kind: z.literal("checklist"),
    items: z.array(ChecklistItemSchema),
  }),
]);

export const ResourceLinkSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  url: z.string().min(1),
});

export const PortableNodeSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["root", "domain", "skill", "milestone"]).default("skill"),
  title: z.string().min(1),
  summary: z.string().default(""),
  notesMd: z.string().default(""),
  iconName: z.string().nullable().optional(),
  iconImageUrl: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  showImageAsNode: z.boolean().optional(),
  imageSize: z.number().min(48).max(240).optional(),
  nodeSize: z.number().min(32).max(180).optional(),
  positionX: z.number().optional(),
  positionY: z.number().optional(),
  unlockMode: z.enum(["ALL", "ANY", "THRESHOLD"]).default("ALL"),
  unlockThreshold: z.number().int().min(1).default(1),
  manualStatus: z.enum(["idle", "in_progress", "completed", "mastered"]).default("idle"),
  forceUnlocked: z.boolean().default(false),
  metricConfig: MetricConfigSchema.default({ kind: "boolean" }),
  resources: z.array(ResourceLinkSchema).default([]),
  xpWeight: z.number().int().min(1).default(10),
  completedAt: z.string().nullable().default(null),
});

export const PortableEdgeSchema = z.object({
  id: z.string().optional(),
  sourceNodeId: z.string().min(1),
  targetNodeId: z.string().min(1),
  edgeKind: z.enum(["prerequisite", "synergy"]).default("prerequisite"),
  label: z.string().nullable().default(null),
});

export const AptrailPortableSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  board: z.object({
    title: z.string().min(1),
    description: z.string().default(""),
    icon: z.string().default("compass"),
    layoutDirection: z.enum(["TB", "LR", "RADIAL", "CUSTOM"]).default("RADIAL"),
  }),
  nodes: z.array(PortableNodeSchema).min(1),
  edges: z.array(PortableEdgeSchema).default([]),
});

export type AptrailPortableDocument = z.infer<typeof AptrailPortableSchema>;
