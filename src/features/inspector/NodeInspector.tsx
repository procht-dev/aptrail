"use client";

import { getNodeBreadcrumb } from "@/core/dag/graph-queries";
import type { ManualStatus, MetricConfig, UnlockMode } from "@/core/dag/types";
import { isSatisfyingState } from "@/core/dag/unlock-engine";
import { NODE_ICON_OPTIONS } from "@/features/canvas/nodes/node-icons";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  CalendarCheck2,
  Crop,
  ExternalLink,
  GitBranchPlus,
  ImagePlus,
  Lock,
  Minus,
  Plus,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ImageCropModal } from "./ImageCropModal";

export function NodeInspector() {
  const nodes = useBoardStore((s) => s.nodes);
  const edges = useBoardStore((s) => s.edges);
  const evaluation = useBoardStore((s) => s.evaluation);

  const updateNodeFields = useBoardStore((s) => s.updateNodeFields);
  const setNodeManualStatus = useBoardStore((s) => s.setNodeManualStatus);
  const setNodeMetricKind = useBoardStore((s) => s.setNodeMetricKind);
  const updateNumericMetricConfig = useBoardStore((s) => s.updateNumericMetricConfig);
  const incrementNumericMetric = useBoardStore((s) => s.incrementNumericMetric);
  const addChecklistItem = useBoardStore((s) => s.addChecklistItem);
  const toggleChecklistItem = useBoardStore((s) => s.toggleChecklistItem);
  const removeChecklistItem = useBoardStore((s) => s.removeChecklistItem);
  const addResourceLink = useBoardStore((s) => s.addResourceLink);
  const removeResourceLink = useBoardStore((s) => s.removeResourceLink);
  const spawnChildNode = useBoardStore((s) => s.spawnChildNode);
  const deleteNode = useBoardStore((s) => s.deleteNode);

  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const isEditMode = useUiStore((s) => s.isEditMode);
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const setInspectorOpen = useUiStore((s) => s.setInspectorOpen);
  const selectNode = useUiStore((s) => s.selectNode);
  const requestConfirm = useUiStore((s) => s.requestConfirm);

  const [newSubItemLabel, setNewSubItemLabel] = useState("");
  const [newResTitle, setNewResTitle] = useState("");
  const [newResUrl, setNewResUrl] = useState("");
  const [cropSession, setCropSession] = useState<{
    src: string;
    mode: "icon" | "reference";
  } | null>(null);

  const node = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const nodeEval = node ? evaluation.evaluations[node.id] : undefined;

  const breadcrumb = useMemo(
    () => (node ? getNodeBreadcrumb(node.id, nodes, edges) : []),
    [node, nodes, edges],
  );

  const upstreamPrereqs = useMemo(() => {
    if (!node) return [];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    return edges
      .filter((e) => e.edgeKind === "prerequisite" && e.targetNodeId === node.id)
      .map((e) => {
        const parent = nodeMap.get(e.sourceNodeId);
        const parentState = evaluation.evaluations[e.sourceNodeId]?.computedState ?? "locked";
        return parent
          ? {
              id: parent.id,
              title: parent.title,
              satisfied: isSatisfyingState(parentState),
            }
          : null;
      })
      .filter((x): x is { id: string; title: string; satisfied: boolean } => x !== null);
  }, [node, nodes, edges, evaluation.evaluations]);

  if (!isEditMode || !isInspectorOpen || !node || !nodeEval) return null;

  const isLocked = nodeEval.computedState === "locked";

  return (
    <aside className="animate-drawer-enter fixed inset-x-0 bottom-0 z-30 flex max-h-[82vh] flex-col rounded-t-2xl border-t border-[#393E46]/12 bg-[#F7F7F7] shadow-[0_-12px_40px_rgba(57,62,70,0.14)] dark:border-[#F7F7F7]/10 dark:bg-[#22252A] md:static md:max-h-none md:w-[376px] md:shrink-0 md:rounded-none md:border-l md:border-t-0 md:shadow-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#393E46]/10 bg-[#EEEEEE]/70 px-4 py-3 dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]">
        <div className="min-w-0 pr-2">
          <p className="truncate text-[11.5px] font-medium text-[#929AAB]">
            {breadcrumb.length > 0 ? breadcrumb.join(" › ") : "Skill trail node"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInspectorOpen(false)}
          className="rounded-lg p-1 text-[#929AAB] hover:bg-white hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
          title="Close inspector (Esc)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Title & Summary */}
        <div className="space-y-2">
          <input
            type="text"
            value={node.title}
            onChange={(e) => updateNodeFields(node.id, { title: e.target.value })}
            placeholder="Name"
            className="w-full rounded-xl border border-transparent bg-transparent px-2 py-1 text-[17px] font-semibold tracking-[-0.015em] text-[#393E46] placeholder-[#929AAB] focus:border-[#393E46]/25 focus:bg-white focus:outline-none dark:text-[#F7F7F7] dark:focus:border-[#F7F7F7]/20 dark:focus:bg-[#2B2F36]"
          />
          <textarea
            rows={2}
            value={node.summary}
            onChange={(e) => updateNodeFields(node.id, { summary: e.target.value })}
            placeholder="Description"
            className="w-full resize-none rounded-xl border border-[#393E46]/12 bg-white px-3 py-2 text-[12.5px] leading-relaxed text-[#393E46] placeholder-[#929AAB] focus:border-[#393E46]/40 focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:text-[#F7F7F7] dark:focus:border-[#F7F7F7]/30 dark:focus:bg-[#2B2F36]"
          />
          {node.completedAt && (
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#EEEEEE] px-2.5 py-1 text-[11px] font-medium text-[#393E46] dark:bg-[#2B2F36] dark:text-[#EEEEEE]">
              <CalendarCheck2 className="h-3.5 w-3.5 text-[#929AAB]" />
              <span>
                Completed{" "}
                {new Date(node.completedAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
            </div>
          )}
        </div>

        {/* Node Icon Picker & Custom Circular Icon Image */}
        <div className="space-y-2.5 rounded-2xl border border-[#393E46]/10 bg-white p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
              Node icon
            </span>
            <div className="flex items-center gap-2">
              {(node.iconName || node.iconImageUrl) && (
                <button
                  type="button"
                  onClick={() =>
                    updateNodeFields(node.id, { iconName: null, iconImageUrl: null })
                  }
                  className="text-[11px] font-medium text-[#929AAB] hover:text-red-500"
                >
                  Reset
                </button>
              )}
              <label className="cursor-pointer rounded-lg border border-[#393E46]/15 bg-[#EEEEEE] px-2.5 py-1 text-[11px] font-medium text-[#393E46] transition-colors hover:bg-[#393E46] hover:text-[#F7F7F7] dark:border-[#F7F7F7]/15 dark:bg-[#393E46] dark:text-[#F7F7F7] dark:hover:bg-[#EEEEEE] dark:hover:text-[#22252A]">
                Select image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        setCropSession({ src: reader.result, mode: "icon" });
                      }
                    };
                    reader.readAsDataURL(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>

          {node.iconImageUrl && (
            <div className="flex items-center gap-2.5 rounded-xl bg-[#F7F7F7] p-2 dark:bg-[#22252A]">
              <div className="h-9 w-9 shrink-0 rounded-full border border-[#393E46]/15 bg-white p-1 dark:border-[#F7F7F7]/15 dark:bg-[#2B2F36]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={node.iconImageUrl}
                  alt="Node icon"
                  className="h-full w-full rounded-full object-cover"
                />
              </div>
              <span className="flex-1 text-[11.5px] text-[#646B77] dark:text-[#C5CBD6]">
                Custom circular icon active
              </span>
            </div>
          )}

          <div className="grid grid-cols-8 gap-1.5">
            {NODE_ICON_OPTIONS.map(({ id, label, Icon }) => {
              const isSelected = !node.iconImageUrl && node.iconName === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={label}
                  onClick={() =>
                    updateNodeFields(node.id, {
                      iconName: isSelected ? null : id,
                      iconImageUrl: null,
                    })
                  }
                  className={`flex h-8 w-full items-center justify-center rounded-lg border transition-colors ${
                    isSelected
                      ? "border-[#393E46] bg-[#393E46] text-[#F7F7F7] dark:border-[#EEEEEE] dark:bg-[#EEEEEE] dark:text-[#22252A]"
                      : "border-transparent bg-[#F7F7F7] text-[#646B77] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:bg-[#22252A] dark:text-[#929AAB] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Visual Reference Image (shown on node hover) */}
        <div className="space-y-2.5 rounded-2xl border border-[#393E46]/10 bg-white p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
              <ImagePlus className="h-3.5 w-3.5 text-[#929AAB]" />
              Hover reference image
            </span>
            {node.imageUrl && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCropSession({ src: node.imageUrl!, mode: "reference" })}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#393E46] hover:underline dark:text-[#EEEEEE]"
                >
                  <Crop className="h-3 w-3" />
                  Crop
                </button>
                <button
                  type="button"
                  onClick={() => updateNodeFields(node.id, { imageUrl: null })}
                  className="text-[11px] font-medium text-[#929AAB] hover:text-red-500"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          {node.imageUrl && (
            <>
              <div className="overflow-hidden rounded-xl border border-[#393E46]/10 bg-[#F7F7F7] dark:border-[#F7F7F7]/10 dark:bg-[#22252A]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={node.imageUrl}
                  alt={node.title}
                  className="max-h-36 w-full object-cover"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#F7F7F7] px-2.5 py-2 text-[12px] font-medium text-[#393E46] dark:bg-[#22252A] dark:text-[#F7F7F7]">
                <span>Show image as node</span>
                <input
                  type="checkbox"
                  checked={Boolean(node.showImageAsNode)}
                  onChange={(e) =>
                    updateNodeFields(node.id, { showImageAsNode: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded accent-[#393E46] dark:accent-[#EEEEEE]"
                />
              </label>

              {node.showImageAsNode && (
                <div className="space-y-1 px-0.5">
                  <div className="flex items-center justify-between text-[11px] text-[#929AAB]">
                    <span>Image node size</span>
                    <span className="font-mono-tabular font-medium text-[#393E46] dark:text-[#F7F7F7]">
                      {node.imageSize ?? 76}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={48}
                    max={220}
                    step={4}
                    value={node.imageSize ?? 76}
                    onChange={(e) =>
                      updateNodeFields(node.id, { imageSize: Number(e.target.value) })
                    }
                    className="w-full accent-[#393E46] dark:accent-[#EEEEEE]"
                  />
                </div>
              )}
            </>
          )}

          <div className="flex items-center gap-2">
            <input
              type="url"
              value={node.imageUrl?.startsWith("data:") ? "" : (node.imageUrl ?? "")}
              onChange={(e) =>
                updateNodeFields(node.id, { imageUrl: e.target.value.trim() || null })
              }
              placeholder="Image URL"
              className="min-w-0 flex-1 rounded-xl border border-[#393E46]/12 bg-[#F7F7F7] px-2.5 py-1.5 text-[12px] text-[#393E46] placeholder-[#929AAB] focus:border-[#393E46]/40 focus:bg-white focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:focus:border-[#F7F7F7]/30 dark:focus:bg-[#22252A]"
            />
            <label className="shrink-0 cursor-pointer rounded-xl border border-[#393E46]/15 bg-[#EEEEEE] px-3 py-1.5 text-[11.5px] font-medium text-[#393E46] transition-colors hover:bg-[#393E46] hover:text-[#F7F7F7] dark:border-[#F7F7F7]/15 dark:bg-[#393E46] dark:text-[#F7F7F7] dark:hover:bg-[#EEEEEE] dark:hover:text-[#22252A]">
              Upload
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      updateNodeFields(node.id, { imageUrl: reader.result });
                    }
                  };
                  reader.readAsDataURL(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>

        {/* Locked Explanation & Force Unlock */}
        {isLocked && (
          <div className="rounded-2xl border border-[#393E46]/10 bg-white p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#393E46] dark:text-[#F7F7F7]">
                <Lock className="h-3.5 w-3.5 text-[#929AAB]" />
                <span>
                  Locked ({nodeEval.satisfiedPrereqCount} of {nodeEval.requiredPrereqCount}{" "}
                  prerequisites complete)
                </span>
              </div>
              <button
                type="button"
                onClick={() => updateNodeFields(node.id, { forceUnlocked: true })}
                className="shrink-0 rounded-lg border border-[#393E46]/15 bg-[#EEEEEE] px-2 py-1 text-[11px] font-medium text-[#393E46] hover:bg-[#393E46] hover:text-[#F7F7F7] dark:border-[#F7F7F7]/15 dark:bg-[#393E46] dark:text-[#F7F7F7] dark:hover:bg-[#EEEEEE] dark:hover:text-[#22252A]"
              >
                Bypass lock
              </button>
            </div>
            {upstreamPrereqs.length > 0 && (
              <ul className="mt-2.5 space-y-1">
                {upstreamPrereqs.map((pr) => (
                  <li key={pr.id} className="flex items-center justify-between text-[12px]">
                    <button
                      type="button"
                      onClick={() => selectNode(pr.id)}
                      className="truncate text-left text-[#646B77] hover:text-[#393E46] hover:underline dark:text-[#C5CBD6] dark:hover:text-[#F7F7F7]"
                    >
                      {pr.title}
                    </button>
                    <span
                      className={
                        pr.satisfied
                          ? "font-medium text-[#393E46] dark:text-[#F7F7F7]"
                          : "font-mono-tabular text-[#929AAB]"
                      }
                    >
                      {pr.satisfied ? "Done" : "Pending"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {node.forceUnlocked && (
          <div className="flex items-center justify-between rounded-xl border border-[#393E46]/15 bg-[#EEEEEE] px-3 py-2 text-[12px] text-[#393E46] dark:border-[#F7F7F7]/15 dark:bg-[#2B2F36] dark:text-[#F7F7F7]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Unlock className="h-3.5 w-3.5 text-[#929AAB]" />
              Prerequisites bypassed
            </span>
            <button
              type="button"
              onClick={() => updateNodeFields(node.id, { forceUnlocked: false })}
              className="text-[11.5px] underline hover:text-[#2B2F36] dark:hover:text-white"
            >
              Restore gate
            </button>
          </div>
        )}

        {/* Node Status & Resizable Node Size Slider */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-[11.5px] font-medium text-[#929AAB]">Status</label>
            <select
              disabled={isLocked}
              value={node.manualStatus}
              onChange={(e) => setNodeManualStatus(node.id, e.target.value as ManualStatus)}
              className="w-full rounded-xl border border-[#393E46]/12 bg-white px-2.5 py-1.5 text-[12.5px] text-[#393E46] focus:border-[#393E46]/40 focus:outline-none disabled:opacity-45 dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:text-[#F7F7F7]"
            >
              <option value="idle">Ready / Not started</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
              <option value="mastered">Mastered</option>
            </select>
          </div>

          <div className="flex flex-col justify-between">
            <div className="mb-1 flex items-center justify-between text-[11.5px]">
              <span className="font-medium text-[#929AAB]">Node size</span>
              <span className="font-mono-tabular font-medium text-[#393E46] dark:text-[#F7F7F7]">
                {node.nodeSize ??
                  (node.type === "root"
                    ? 62
                    : node.type === "domain" || node.type === "milestone"
                      ? 54
                      : 46)}
                px
              </span>
            </div>
            <input
              type="range"
              min={36}
              max={140}
              step={2}
              value={
                node.nodeSize ??
                (node.type === "root"
                  ? 62
                  : node.type === "domain" || node.type === "milestone"
                    ? 54
                    : 46)
              }
              onChange={(e) => updateNodeFields(node.id, { nodeSize: Number(e.target.value) })}
              className="my-auto w-full accent-[#393E46] dark:accent-[#EEEEEE]"
            />
          </div>
        </div>

        {/* Prerequisite Gate Logic (ALL / ANY / THRESHOLD) */}
        {upstreamPrereqs.length >= 2 && (
          <div className="rounded-2xl border border-[#393E46]/10 bg-white p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                Unlock rule ({upstreamPrereqs.length} prerequisites)
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EEEEEE] p-1 dark:bg-[#22252A]">
              {(
                [
                  { mode: "ALL", label: "All required" },
                  { mode: "ANY", label: "Any 1" },
                  { mode: "THRESHOLD", label: "At least K" },
                ] as { mode: UnlockMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => updateNodeFields(node.id, { unlockMode: opt.mode })}
                  className={`rounded-lg py-1 text-[11.5px] font-medium ${
                    node.unlockMode === opt.mode
                      ? "bg-white text-[#393E46] shadow-xs dark:bg-[#393E46] dark:text-[#F7F7F7]"
                      : "text-[#929AAB] hover:text-[#393E46] dark:hover:text-[#F7F7F7]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {node.unlockMode === "THRESHOLD" && (
              <div className="mt-2.5 flex items-center justify-between text-[12px] text-[#646B77] dark:text-[#C5CBD6]">
                <span>Minimum completed prerequisites</span>
                <input
                  type="number"
                  min={1}
                  max={upstreamPrereqs.length}
                  value={node.unlockThreshold}
                  onChange={(e) =>
                    updateNodeFields(node.id, {
                      unlockThreshold: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="font-mono-tabular w-16 rounded-lg border border-[#393E46]/15 bg-[#F7F7F7] px-2 py-1 text-right text-[#393E46] dark:border-[#F7F7F7]/15 dark:bg-[#22252A] dark:text-[#F7F7F7]"
                />
              </div>
            )}
          </div>
        )}

        {/* Finite Milestone Metric Section */}
        <div className="rounded-2xl border border-[#393E46]/10 bg-white p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
              Milestone tracking
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EEEEEE] p-1 dark:bg-[#22252A]">
            {(
              [
                { kind: "boolean", label: "Checkbox" },
                { kind: "numeric", label: "Target count" },
                { kind: "checklist", label: "Sub-steps" },
              ] as { kind: MetricConfig["kind"]; label: string }[]
            ).map((tab) => (
              <button
                key={tab.kind}
                type="button"
                onClick={() => setNodeMetricKind(node.id, tab.kind)}
                className={`rounded-lg py-1 text-[11.5px] font-medium ${
                  node.metricConfig.kind === tab.kind
                    ? "bg-white text-[#393E46] shadow-xs dark:bg-[#393E46] dark:text-[#F7F7F7]"
                    : "text-[#929AAB] hover:text-[#393E46] dark:hover:text-[#F7F7F7]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Numeric Target Controls */}
          {node.metricConfig.kind === "numeric" && (
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-[14px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                  {node.metricConfig.current} / {node.metricConfig.target}{" "}
                  <span className="font-normal text-[#929AAB]">{node.metricConfig.unit}</span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => incrementNumericMetric(node.id, -1)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#393E46]/12 bg-[#F7F7F7] text-[#393E46] hover:bg-[#EEEEEE] disabled:opacity-40 dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => incrementNumericMetric(node.id, 1)}
                    className="font-mono-tabular h-7 rounded-lg bg-[#393E46] px-2.5 text-[11.5px] font-medium text-[#F7F7F7] hover:bg-[#2B2F36] disabled:opacity-40 dark:bg-[#EEEEEE] dark:text-[#22252A] dark:hover:bg-white"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => incrementNumericMetric(node.id, 5)}
                    className="font-mono-tabular h-7 rounded-lg border border-[#393E46]/12 bg-[#F7F7F7] px-2 text-[11.5px] text-[#393E46] hover:bg-[#EEEEEE] disabled:opacity-40 dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:hover:bg-[#393E46]"
                  >
                    +5
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#929AAB]">
                    Target goal
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={node.metricConfig.target}
                    onChange={(e) =>
                      updateNumericMetricConfig(node.id, {
                        target: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="font-mono-tabular w-full rounded-lg border border-[#393E46]/12 bg-[#F7F7F7] px-2.5 py-1 text-[12px] text-[#393E46] focus:border-[#393E46]/40 focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#929AAB]">Unit</label>
                  <input
                    type="text"
                    value={node.metricConfig.unit}
                    onChange={(e) => updateNumericMetricConfig(node.id, { unit: e.target.value })}
                    placeholder="reps, pages..."
                    className="w-full rounded-lg border border-[#393E46]/12 bg-[#F7F7F7] px-2.5 py-1 text-[12px] text-[#393E46] placeholder-[#929AAB] focus:border-[#393E46]/40 focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Checklist Sub-steps Controls */}
          {node.metricConfig.kind === "checklist" && (
            <div className="mt-3 space-y-2">
              {node.metricConfig.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F7F7] px-2.5 py-1.5 dark:bg-[#22252A]"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-[12.5px]">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={item.completed}
                      onChange={() => toggleChecklistItem(node.id, item.id)}
                      className="h-3.5 w-3.5 rounded accent-[#393E46] dark:accent-[#EEEEEE]"
                    />
                    <span
                      className={`truncate ${
                        item.completed
                          ? "text-[#929AAB] line-through"
                          : "text-[#393E46] dark:text-[#F7F7F7]"
                      }`}
                    >
                      {item.label}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => removeChecklistItem(node.id, item.id)}
                    className="text-[#929AAB] hover:text-red-500 dark:hover:text-red-400"
                    title="Remove sub-step"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSubItemLabel.trim()) return;
                  addChecklistItem(node.id, newSubItemLabel);
                  setNewSubItemLabel("");
                }}
                className="flex gap-1.5 pt-1"
              >
                <input
                  type="text"
                  value={newSubItemLabel}
                  onChange={(e) => setNewSubItemLabel(e.target.value)}
                  placeholder="Sub-step"
                  className="flex-1 rounded-lg border border-[#393E46]/12 bg-[#F7F7F7] px-2.5 py-1 text-[12px] text-[#393E46] placeholder-[#929AAB] focus:border-[#393E46]/40 focus:bg-white focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#22252A] dark:text-[#F7F7F7] dark:focus:border-[#F7F7F7]/30 dark:focus:bg-[#22252A]"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-[#393E46]/15 bg-[#EEEEEE] px-2.5 py-1 text-[12px] font-medium text-[#393E46] hover:bg-[#393E46] hover:text-[#F7F7F7] dark:border-[#F7F7F7]/15 dark:bg-[#393E46] dark:text-[#F7F7F7] dark:hover:bg-[#EEEEEE] dark:hover:text-[#22252A]"
                >
                  Add
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Notes */}
        <div>
          <label className="mb-1.5 block text-[12px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
            Notes
          </label>
          <textarea
            rows={4}
            value={node.notesMd}
            onChange={(e) => updateNodeFields(node.id, { notesMd: e.target.value })}
            className="w-full rounded-2xl border border-[#393E46]/12 bg-white p-3 text-[12.5px] leading-relaxed text-[#393E46] focus:border-[#393E46]/40 focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:text-[#F7F7F7]"
          />
        </div>

        {/* Reference Links */}
        <div>
          <label className="mb-1.5 block text-[12px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
            Reference links
          </label>
          {node.resources.length > 0 && (
            <div className="mb-2 space-y-1.5">
              {node.resources.map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#393E46]/10 bg-white px-2.5 py-1.5 text-[12px] dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]"
                >
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium text-[#393E46] hover:underline dark:text-[#F7F7F7]"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0 text-[#929AAB]" />
                    <span className="truncate">{res.title}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => removeResourceLink(node.id, res.id)}
                    className="text-[#929AAB] hover:text-red-500 dark:hover:text-red-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newResTitle.trim() || !newResUrl.trim()) return;
              addResourceLink(node.id, newResTitle, newResUrl);
              setNewResTitle("");
              setNewResUrl("");
            }}
            className="grid grid-cols-[1fr_1fr_auto] gap-1.5"
          >
            <input
              type="text"
              value={newResTitle}
              onChange={(e) => setNewResTitle(e.target.value)}
              placeholder="Name"
              className="min-w-0 rounded-lg border border-[#393E46]/12 bg-white px-2 py-1 text-[11.5px] text-[#393E46] placeholder-[#929AAB] focus:border-[#393E46]/40 focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:text-[#F7F7F7] dark:focus:bg-[#2B2F36]"
            />
            <input
              type="text"
              value={newResUrl}
              onChange={(e) => setNewResUrl(e.target.value)}
              placeholder="https://..."
              className="min-w-0 rounded-lg border border-[#393E46]/12 bg-white px-2 py-1 text-[11.5px] text-[#393E46] placeholder-[#929AAB] focus:border-[#393E46]/40 focus:outline-none dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:text-[#F7F7F7] dark:focus:bg-[#2B2F36]"
            />
            <button
              type="submit"
              className="rounded-lg border border-[#393E46]/15 bg-[#EEEEEE] px-2 text-[11.5px] text-[#393E46] hover:bg-[#393E46] hover:text-[#F7F7F7] dark:border-[#F7F7F7]/15 dark:bg-[#393E46] dark:text-[#F7F7F7] dark:hover:bg-[#EEEEEE] dark:hover:text-[#22252A]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between border-t border-[#393E46]/10 bg-[#EEEEEE]/75 px-4 py-3 dark:border-[#F7F7F7]/10 dark:bg-[#2B2F36]">
        <button
          type="button"
          onClick={() => spawnChildNode(node.id)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#393E46]/15 bg-white px-3 py-1.5 text-[12px] font-medium text-[#393E46] shadow-xs hover:bg-[#393E46] hover:text-[#F7F7F7] dark:border-[#F7F7F7]/15 dark:bg-[#393E46] dark:text-[#F7F7F7] dark:hover:bg-[#EEEEEE] dark:hover:text-[#22252A]"
        >
          <GitBranchPlus className="h-3.5 w-3.5" />
          Branch child skill
        </button>

        <button
          type="button"
          onClick={() =>
            requestConfirm({
              title: "Delete node?",
              description: `Are you sure you want to delete "${node.title}" and remove its connections?`,
              confirmLabel: "Delete node",
              onConfirm: () => deleteNode(node.id),
            })
          }
          className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-[#929AAB] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/60 dark:hover:text-red-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </button>
      </div>

      <ImageCropModal
        imageSrc={cropSession?.src ?? null}
        mode={cropSession?.mode ?? "reference"}
        onClose={() => setCropSession(null)}
        onApply={(croppedDataUrl) => {
          if (!cropSession) return;
          if (cropSession.mode === "icon") {
            updateNodeFields(node.id, { iconImageUrl: croppedDataUrl, iconName: null });
          } else {
            updateNodeFields(node.id, { imageUrl: croppedDataUrl });
          }
        }}
      />
    </aside>
  );
}
