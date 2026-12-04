import type { LayoutDirection } from "@/core/dag/types";
import type { AptrailPortableDocument } from "@/core/portable/schema";

export type TreeStructureId = "blank" | "linear" | "branching" | "hub" | "diamond";

export interface TreeStructureMeta {
  id: TreeStructureId;
  name: string;
  description: string;
  defaultNodeCount: number;
  defaultDirection: LayoutDirection;
}

export const TREE_STRUCTURES: TreeStructureMeta[] = [
  {
    id: "hub",
    name: "Radial Hub",
    description: "Central goal branching outward",
    defaultNodeCount: 7,
    defaultDirection: "RADIAL",
  },
  {
    id: "branching",
    name: "Branching Tree",
    description: "Balanced multi-level paths",
    defaultNodeCount: 7,
    defaultDirection: "TB",
  },
  {
    id: "linear",
    name: "Straight Line",
    description: "Sequential step-by-step",
    defaultNodeCount: 4,
    defaultDirection: "TB",
  },
  {
    id: "diamond",
    name: "Converging",
    description: "Parallel paths to one goal",
    defaultNodeCount: 5,
    defaultDirection: "TB",
  },
  {
    id: "blank",
    name: "Single Root",
    description: "Start with base node(s)",
    defaultNodeCount: 1,
    defaultDirection: "RADIAL",
  },
];

export function buildTreeStructureDocument(
  structureId: TreeStructureId,
  title: string,
  layoutDirection: LayoutDirection,
  requestedCount?: number,
): AptrailPortableDocument {
  const safeTitle = title.trim() || "Untitled Map";
  const now = new Date().toISOString();
  const meta = TREE_STRUCTURES.find((t) => t.id === structureId);
  const count = Math.max(1, Math.round(requestedCount ?? meta?.defaultNodeCount ?? 1));

  const makeNode = (
    id: string,
    nodeTitle: string,
    type: "root" | "domain" | "skill" | "milestone",
  ): AptrailPortableDocument["nodes"][number] => ({
    id,
    type,
    title: nodeTitle,
    summary: "",
    notesMd: "",
    unlockMode: "ALL",
    unlockThreshold: 1,
    manualStatus: "idle",
    forceUnlocked: false,
    metricConfig: { kind: "boolean" },
    resources: [],
    xpWeight: type === "root" ? 15 : type === "milestone" ? 20 : 10,
    completedAt: null,
  });

  const makeEdge = (sourceNodeId: string, targetNodeId: string) => ({
    sourceNodeId,
    targetNodeId,
    edgeKind: "prerequisite" as const,
    label: null,
  });

  const nodes: AptrailPortableDocument["nodes"] = [makeNode("n1", safeTitle, "root")];
  const edges: AptrailPortableDocument["edges"] = [];

  if (count > 1) {
    switch (structureId) {
      case "blank":
      case "linear": {
        for (let i = 2; i <= count; i++) {
          const isLast = i === count && count >= 3;
          nodes.push(
            makeNode(
              `n${i}`,
              isLast ? "Final Milestone" : i === 2 ? "Phase 1" : `Step ${i - 1}`,
              isLast ? "milestone" : i === 2 ? "domain" : "skill",
            ),
          );
          edges.push(makeEdge(`n${i - 1}`, `n${i}`));
        }
        break;
      }

      case "hub": {
        const primarySpokes = Math.min(count - 1, 8);
        for (let i = 2; i <= primarySpokes + 1; i++) {
          nodes.push(makeNode(`n${i}`, `Branch ${i - 1}`, "domain"));
          edges.push(makeEdge("n1", `n${i}`));
        }
        for (let i = primarySpokes + 2; i <= count; i++) {
          const parentIdx = ((i - (primarySpokes + 2)) % primarySpokes) + 2;
          nodes.push(makeNode(`n${i}`, `Step ${i - 1}`, "skill"));
          edges.push(makeEdge(`n${parentIdx}`, `n${i}`));
        }
        break;
      }

      case "branching": {
        for (let i = 2; i <= count; i++) {
          const parentIdx = Math.floor(i / 2);
          const type = i <= 3 ? "domain" : "skill";
          nodes.push(
            makeNode(`n${i}`, i <= 3 ? `Path ${i === 2 ? "A" : "B"}` : `Step ${i - 3}`, type),
          );
          edges.push(makeEdge(`n${parentIdx}`, `n${i}`));
        }
        break;
      }

      case "diamond": {
        if (count === 2) {
          nodes.push(makeNode("n2", "Milestone", "milestone"));
          edges.push(makeEdge("n1", "n2"));
        } else if (count === 3) {
          nodes.push(makeNode("n2", "Track A", "domain"));
          nodes.push(makeNode("n3", "Milestone", "milestone"));
          edges.push(makeEdge("n1", "n2"), makeEdge("n2", "n3"));
        } else {
          const mergeIndex = count >= 5 ? count - 1 : count;
          const trackCount = Math.min(4, Math.max(2, mergeIndex - 2));
          for (let t = 0; t < trackCount; t++) {
            const id = `n${t + 2}`;
            nodes.push(makeNode(id, `Track ${String.fromCharCode(65 + t)}`, "domain"));
            edges.push(makeEdge("n1", id));
          }
          // Any intermediate nodes extend along tracks round-robin
          const trackHeads = Array.from({ length: trackCount }, (_, idx) => `n${idx + 2}`);
          for (let i = trackCount + 2; i < mergeIndex; i++) {
            const lane = (i - (trackCount + 2)) % trackCount;
            const id = `n${i}`;
            nodes.push(makeNode(id, `Step ${i - trackCount - 1}`, "skill"));
            edges.push(makeEdge(trackHeads[lane]!, id));
            trackHeads[lane] = id;
          }
          const mergeId = `n${mergeIndex}`;
          nodes.push(makeNode(mergeId, "Milestone", "milestone"));
          for (const headId of trackHeads) {
            edges.push(makeEdge(headId, mergeId));
          }
          for (let i = mergeIndex + 1; i <= count; i++) {
            nodes.push(makeNode(`n${i}`, "Mastery", "skill"));
            edges.push(makeEdge(`n${i - 1}`, `n${i}`));
          }
        }
        break;
      }
    }
  }

  return {
    schemaVersion: 1,
    exportedAt: now,
    board: {
      title: safeTitle,
      description: `Created with ${meta?.name ?? "Custom"} template`,
      icon: "compass",
      layoutDirection,
    },
    nodes,
    edges,
  };
}
