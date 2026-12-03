"use client";

import type { LayoutDirection } from "@/core/dag/types";
import {
  TREE_STRUCTURES,
  type TreeStructureId,
  buildTreeStructureDocument,
} from "@/features/templates/tree-structures";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

interface PreviewPoint {
  id: string;
  x: number;
  y: number;
  isRoot: boolean;
}

interface PreviewEdge {
  from: PreviewPoint;
  to: PreviewPoint;
}

const SLIDER_MAX = 24;

/**
 * Dynamically computes normalized SVG preview coordinates (in a 320x190 viewBox)
 * for any template, flow direction, and node count.
 */
function computePreviewGraph(
  structureId: TreeStructureId,
  direction: LayoutDirection,
  nodeCount: number,
): { nodes: PreviewPoint[]; edges: PreviewEdge[]; nodeRadius: number } {
  const doc = buildTreeStructureDocument(structureId, "Root", direction, nodeCount);
  const childrenMap = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const n of doc.nodes) {
    childrenMap.set(n.id, []);
    inDegree.set(n.id, 0);
  }
  for (const e of doc.edges) {
    childrenMap.get(e.sourceNodeId)?.push(e.targetNodeId);
    inDegree.set(e.targetNodeId, (inDegree.get(e.targetNodeId) ?? 0) + 1);
  }

  // BFS spanning tree & depth layers
  const treeChildren = new Map<string, string[]>();
  const depthMap = new Map<string, number>();
  const visited = new Set<string>(["n1"]);
  const queue: string[] = ["n1"];
  treeChildren.set("n1", []);
  depthMap.set("n1", 0);

  let maxDepth = 0;
  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++]!;
    const currDepth = depthMap.get(curr) ?? 0;
    for (const next of childrenMap.get(curr) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        treeChildren.set(next, []);
        treeChildren.get(curr)!.push(next);
        depthMap.set(next, currDepth + 1);
        maxDepth = Math.max(maxDepth, currDepth + 1);
        queue.push(next);
      }
    }
  }

  const posMap = new Map<string, { x: number; y: number }>();

  if (direction === "RADIAL") {
    const cx = 160;
    const cy = 95;
    const leafWeight = new Map<string, number>();
    const calcWeight = (id: string): number => {
      const kids = treeChildren.get(id) ?? [];
      if (kids.length === 0) {
        leafWeight.set(id, 1);
        return 1;
      }
      const w = kids.reduce((sum, k) => sum + calcWeight(k), 0);
      leafWeight.set(id, w);
      return w;
    };
    calcWeight("n1");

    const maxR = 76;
    const ringStep = maxDepth > 0 ? maxR / maxDepth : 0;

    const place = (id: string, depth: number, aStart: number, aEnd: number) => {
      const mid = (aStart + aEnd) / 2;
      const r = depth * ringStep;
      posMap.set(id, {
        x: cx + Math.cos(mid) * r,
        y: cy + Math.sin(mid) * r,
      });
      const kids = treeChildren.get(id) ?? [];
      if (kids.length === 0) return;
      const totalW = kids.reduce((s, k) => s + (leafWeight.get(k) ?? 1), 0);
      let cursor = aStart;
      for (const k of kids) {
        const share = ((leafWeight.get(k) ?? 1) / totalW) * (aEnd - aStart);
        place(k, depth + 1, cursor, cursor + share);
        cursor += share;
      }
    };
    place("n1", 0, -Math.PI / 2, (Math.PI * 3) / 2);
  } else {
    // Group nodes by depth layer for TB / LR
    const layers = new Map<number, string[]>();
    for (const n of doc.nodes) {
      const d = depthMap.get(n.id) ?? 0;
      const list = layers.get(d);
      if (list) list.push(n.id);
      else layers.set(d, [n.id]);
    }

    const padX = 32;
    const padY = 24;
    const usableW = 320 - padX * 2;
    const usableH = 190 - padY * 2;

    for (let d = 0; d <= maxDepth; d++) {
      const ids = layers.get(d) ?? [];
      const depthRatio = maxDepth === 0 ? 0.5 : d / maxDepth;

      ids.forEach((id, idx) => {
        const breadthRatio = ids.length === 1 ? 0.5 : idx / (ids.length - 1);
        if (direction === "TB") {
          posMap.set(id, {
            x: padX + breadthRatio * usableW,
            y: padY + depthRatio * usableH,
          });
        } else {
          posMap.set(id, {
            x: padX + depthRatio * usableW,
            y: padY + breadthRatio * usableH,
          });
        }
      });
    }
  }

  const nodeRadius = nodeCount > 18 ? 6 : nodeCount > 10 ? 7.5 : 9;

  const nodes: PreviewPoint[] = doc.nodes.map((n) => {
    const pt = posMap.get(n.id) ?? { x: 160, y: 95 };
    return {
      id: n.id,
      x: pt.x,
      y: pt.y,
      isRoot: n.type === "root",
    };
  });

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const edges: PreviewEdge[] = doc.edges
    .map((e) => {
      const from = nodeById.get(e.sourceNodeId);
      const to = nodeById.get(e.targetNodeId);
      return from && to ? { from, to } : null;
    })
    .filter((e): e is PreviewEdge => e !== null);

  return { nodes, edges, nodeRadius };
}

export function NewGoalModal() {
  const isOpen = useUiStore((s) => s.isNewGoalModalOpen);
  const setNewGoalModalOpen = useUiStore((s) => s.setNewGoalModalOpen);
  const createBoardFromStructure = useBoardStore((s) => s.createBoardFromStructure);

  const [title, setTitle] = useState("");
  const [structureId, setStructureId] = useState<TreeStructureId>("hub");
  const [nodeCount, setNodeCount] = useState<number>(7);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const layoutDirection: LayoutDirection =
    TREE_STRUCTURES.find((t) => t.id === structureId)?.defaultDirection ?? "RADIAL";

  useEffect(() => {
    if (isOpen) {
      setTitle("");
      setStructureId("hub");
      setNodeCount(7);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const handleSelectStructure = (id: TreeStructureId) => {
    setStructureId(id);
    const meta = TREE_STRUCTURES.find((t) => t.id === id);
    if (meta) {
      setNodeCount(meta.defaultNodeCount);
    }
  };

  const preview = useMemo(
    () => computePreviewGraph(structureId, layoutDirection, nodeCount),
    [structureId, layoutDirection, nodeCount],
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await createBoardFromStructure(structureId, title, layoutDirection, nodeCount);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      onClick={() => setNewGoalModalOpen(false)}
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-[#393E46]/28 p-4 backdrop-blur-[3px] dark:bg-black/55"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-enter w-full max-w-xl overflow-hidden rounded-2xl border border-[#393E46]/12 bg-white shadow-[0_24px_60px_rgba(57,62,70,0.18),0_4px_14px_rgba(57,62,70,0.08)] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:shadow-[0_28px_70px_rgba(0,0,0,0.62)]"
      >
        <div className="flex items-center justify-between border-b border-[#EEEEEE] px-5 py-4 dark:border-[#393E46]">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#393E46] dark:text-[#F7F7F7]">
              New Map
            </h2>
            <p className="mt-0.5 text-[12px] text-[#929AAB]">
              Pick a tree structure & node count, then edit directly on canvas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNewGoalModalOpen(false)}
            className="rounded-lg p-1.5 text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Minimalist Name Input (no label, dark-mode safe focus background) */}
          <div>
            <input
              id="node-map-title"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Name"
              className="w-full rounded-xl border border-[#393E46]/14 bg-[#F7F7F7] px-3.5 py-2.5 text-[14px] font-medium text-[#393E46] placeholder-[#929AAB] focus:border-[#393E46]/45 focus:bg-white focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:focus:border-[#F7F7F7]/35 dark:focus:bg-[#22252A]"
            />
          </div>

          {/* Tree Structure Templates + Live Preview + Node Count Slider */}
          <div className="grid gap-3.5 sm:grid-cols-[196px_1fr]">
            <div className="space-y-1.5">
              <span className="block text-[11.5px] font-medium text-[#929AAB]">Tree template</span>
              <div className="space-y-1">
                {TREE_STRUCTURES.map((tpl) => {
                  const active = structureId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectStructure(tpl.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                        active
                          ? "border-[#393E46] bg-[#393E46] text-[#F7F7F7] shadow-xs dark:border-[#EEEEEE] dark:bg-[#EEEEEE] dark:text-[#22252A]"
                          : "border-[#393E46]/10 bg-[#F7F7F7] text-[#393E46] hover:bg-[#EEEEEE] dark:border-[#F7F7F7]/10 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:hover:bg-[#323740]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[12px] font-semibold">{tpl.name}</div>
                        <div
                          className={`truncate text-[10.5px] ${
                            active ? "text-[#F7F7F7]/75 dark:text-[#22252A]/75" : "text-[#929AAB]"
                          }`}
                        >
                          {tpl.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Visual Preview + Node Count Slider */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-medium text-[#929AAB]">Map preview</span>
                <span className="font-mono-tabular text-[11px] text-[#929AAB]">
                  {preview.nodes.length} {preview.nodes.length === 1 ? "node" : "nodes"}
                </span>
              </div>

              <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-[#393E46]/12 bg-[#F7F7F7] dark:border-[#F7F7F7]/12 dark:bg-[#22252A]">
                {/* Subtle Architectural Grid */}
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  <defs>
                    <pattern id="preview-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <path
                        d="M 20 0 L 0 0 0 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="0.7"
                        className="text-[#929AAB]/20 dark:text-[#929AAB]/12"
                      />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#preview-grid)" />
                </svg>

                {/* Live Graph Preview */}
                <svg
                  viewBox="0 0 320 190"
                  className="relative z-10 h-[184px] w-full"
                  aria-label="Node map structure preview"
                >
                  {preview.edges.map((edge) => {
                    const dx = edge.to.x - edge.from.x;
                    const dy = edge.to.y - edge.from.y;
                    const dist = Math.hypot(dx, dy) || 1;
                    const rFrom = edge.from.isRoot ? preview.nodeRadius + 3 : preview.nodeRadius;
                    const rTo = edge.to.isRoot ? preview.nodeRadius + 3 : preview.nodeRadius;
                    const x1 = edge.from.x + (dx / dist) * rFrom;
                    const y1 = edge.from.y + (dy / dist) * rFrom;
                    const x2 = edge.to.x - (dx / dist) * rTo;
                    const y2 = edge.to.y - (dy / dist) * rTo;
                    return (
                      <line
                        key={`${edge.from.id}-${edge.to.id}`}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        className="text-[#929AAB] transition-all duration-200"
                      />
                    );
                  })}

                  {preview.nodes.map((node) => (
                    <g
                      key={node.id}
                      style={{
                        transform: `translate(${node.x}px, ${node.y}px)`,
                        transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
                      }}
                    >
                      <circle
                        r={node.isRoot ? preview.nodeRadius + 3 : preview.nodeRadius}
                        className={
                          node.isRoot
                            ? "fill-[#393E46] stroke-[#393E46] dark:fill-[#EEEEEE] dark:stroke-[#EEEEEE]"
                            : "fill-white stroke-[#393E46]/70 dark:fill-[#323740] dark:stroke-[#EEEEEE]/65"
                        }
                        strokeWidth="1.6"
                      />
                      {node.isRoot && (
                        <circle r={3} className="fill-[#F7F7F7] dark:fill-[#22252A]" />
                      )}
                    </g>
                  ))}
                </svg>

                {title.trim() && (
                  <span className="pointer-events-none absolute bottom-2 left-2.5 max-w-[85%] truncate rounded-md border border-[#393E46]/10 bg-white/85 px-2 py-0.5 text-[10.5px] font-medium text-[#393E46] backdrop-blur-xs dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]/85 dark:text-[#F7F7F7]">
                    {title.trim()}
                  </span>
                )}
              </div>

              {/* Node Count Slider (1–24) + Custom Free-Entry Number Input */}
              <div className="flex items-center gap-3 rounded-xl border border-[#393E46]/10 bg-[#F7F7F7] px-3 py-2 dark:border-[#F7F7F7]/10 dark:bg-[#22252A]">
                <span className="shrink-0 text-[11.5px] font-medium text-[#929AAB]">Nodes</span>
                <input
                  type="range"
                  min={1}
                  max={SLIDER_MAX}
                  value={Math.min(SLIDER_MAX, nodeCount)}
                  onChange={(e) => setNodeCount(Math.max(1, Number(e.target.value)))}
                  className="w-full accent-[#393E46] dark:accent-[#EEEEEE]"
                />
                <input
                  type="number"
                  min={1}
                  value={nodeCount}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed)) {
                      setNodeCount(Math.max(1, parsed));
                    }
                  }}
                  aria-label="Node count"
                  className="font-mono-tabular w-14 shrink-0 rounded-lg border border-[#393E46]/14 bg-white px-2 py-1 text-center text-[12px] font-medium text-[#393E46] focus:border-[#393E46]/45 focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:text-[#F7F7F7] dark:focus:bg-[#2B2F36]"
                />
              </div>
            </div>
          </div>

          {/* Submit */}
          <div className="flex items-center justify-end gap-2 border-t border-[#EEEEEE] pt-4 dark:border-[#393E46]">
            <button
              type="button"
              onClick={() => setNewGoalModalOpen(false)}
              className="rounded-xl px-3.5 py-2 text-[12.5px] font-medium text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#393E46] px-4 py-2 text-[12.5px] font-medium text-[#F7F7F7] shadow-[0_2px_8px_rgba(57,62,70,0.18)] hover:bg-[#2B2F36] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#EEEEEE] dark:text-[#22252A] dark:hover:bg-white"
            >
              Create & edit
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
