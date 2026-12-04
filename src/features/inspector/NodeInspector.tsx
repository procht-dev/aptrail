"use client";

import { getNodeBreadcrumb } from "@/core/dag/graph-queries";
import type { ManualStatus, MetricConfig, UnlockMode } from "@/core/dag/types";
import { isSatisfyingState } from "@/core/dag/unlock-engine";
import { getDefaultNodeDiameter } from "@/features/canvas/node-geometry";
import { NODE_ICON_OPTIONS } from "@/features/canvas/nodes/node-icons";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import {
  CalendarCheck2,
  Crop,
  ExternalLink,
  ImagePlus,
  Lock,
  Minus,
  Plus,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ImageCropModal } from "./ImageCropModal";

const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024;
const MAX_REFERENCE_DIM = 1200;

function readAndDownscaleReferenceImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Invalid image data."));
        return;
      }
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h) {
          resolve(rawDataUrl);
          return;
        }
        const scale = Math.min(1, MAX_REFERENCE_DIM / Math.max(w, h));
        const outW = Math.max(1, Math.round(w * scale));
        const outH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, outW, outH);
        let compressed = canvas.toDataURL("image/webp", 0.85);
        if (!compressed.startsWith("data:image/")) {
          compressed = canvas.toDataURL("image/png");
        }
        resolve(compressed);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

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
  const [uploadError, setUploadError] = useState<string | null>(null);

  const node = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const effectiveNodeSize = node ? (node.nodeSize ?? getDefaultNodeDiameter(node.type)) : 56;
  const [nodeSizeDraft, setNodeSizeDraft] = useState(() => String(effectiveNodeSize));

  useEffect(() => {
    setNodeSizeDraft(String(effectiveNodeSize));
  }, [effectiveNodeSize]);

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
    <aside className="animate-drawer-enter fixed inset-x-0 bottom-0 z-30 flex max-h-[82vh] flex-col rounded-t-2xl border-t border-hairline bg-canvas shadow-[0_-12px_40px_rgba(57,62,70,0.14)] md:static md:max-h-none md:w-[376px] md:shrink-0 md:rounded-none md:border-l md:border-t-0 md:shadow-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-hairline bg-panel/70 px-4 py-3">
        <div className="min-w-0 pr-2">
          <p className="truncate text-[11px] font-medium text-muted">
            {breadcrumb.length > 0 ? breadcrumb.join(" › ") : "Map node"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInspectorOpen(false)}
          className="rounded-lg p-1 text-muted hover:bg-card hover:text-ink"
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
            className="w-full rounded-xl border border-transparent bg-transparent px-2 py-1 text-[17px] font-semibold tracking-[-0.015em] text-ink placeholder-muted focus:border-strong focus:bg-card focus:outline-none"
          />
          <input
            type="text"
            value={node.customLabel ?? ""}
            onChange={(e) => updateNodeFields(node.id, { customLabel: e.target.value })}
            placeholder="Label"
            aria-label="Custom node label"
            className="w-full rounded-xl border border-hairline bg-card px-3 py-1.5 text-xs font-medium text-ink placeholder-muted focus:border-strong focus:outline-none"
          />
          <textarea
            rows={2}
            value={node.summary}
            onChange={(e) => updateNodeFields(node.id, { summary: e.target.value })}
            placeholder="Description"
            className="w-full resize-none rounded-xl border border-hairline bg-card px-3 py-2 text-[13px] leading-relaxed text-ink placeholder-muted focus:border-strong focus:outline-none"
          />
          {node.completedAt && (
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-subtle px-2.5 py-1 text-[11px] font-medium text-ink">
              <CalendarCheck2 className="h-3.5 w-3.5 text-muted" />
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
        <div className="space-y-2.5 rounded-2xl border border-hairline bg-card p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">Node icon</span>
            <div className="flex items-center gap-2">
              {(node.iconName || node.iconImageUrl) && (
                <button
                  type="button"
                  onClick={() => updateNodeFields(node.id, { iconName: null, iconImageUrl: null })}
                  className="text-[11px] font-medium text-muted hover:text-red-500"
                >
                  Reset
                </button>
              )}
              <label className="cursor-pointer rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:bg-contrast hover:text-on-contrast">
                Select image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    if (!file.type.startsWith("image/")) {
                      setUploadError("Please select a valid image file.");
                      return;
                    }
                    if (file.size > MAX_IMAGE_FILE_BYTES) {
                      setUploadError("Image must be 5 MB or smaller.");
                      return;
                    }
                    setUploadError(null);
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        setCropSession({ src: reader.result, mode: "icon" });
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
            </div>
          </div>

          {node.iconImageUrl && (
            <div className="flex items-center gap-2.5 rounded-xl bg-canvas p-2">
              <div className="h-9 w-9 shrink-0 rounded-full border border-hairline bg-card p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={node.iconImageUrl}
                  alt="Node icon"
                  className="h-full w-full rounded-full object-cover"
                />
              </div>
              <span className="flex-1 text-[11px] text-body">Custom circular icon active</span>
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
                      ? "border-ink bg-contrast text-on-contrast"
                      : "border-transparent bg-canvas text-body hover:bg-subtle hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Visual Reference Image (shown on node hover) */}
        <div className="space-y-2.5 rounded-2xl border border-hairline bg-card p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <ImagePlus className="h-3.5 w-3.5 text-muted" />
              Hover reference image
            </span>
            {node.imageUrl && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCropSession({ src: node.imageUrl!, mode: "reference" })}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-ink hover:underline"
                >
                  <Crop className="h-3 w-3" />
                  Crop
                </button>
                <button
                  type="button"
                  onClick={() => updateNodeFields(node.id, { imageUrl: null })}
                  className="text-[11px] font-medium text-muted hover:text-red-500"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          {node.imageUrl && (
            <>
              <div className="overflow-hidden rounded-xl border border-hairline bg-canvas">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={node.imageUrl}
                  alt={node.title}
                  className="max-h-36 w-full object-cover"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl bg-canvas px-2.5 py-2 text-xs font-medium text-ink">
                <span>Show image as node</span>
                <input
                  type="checkbox"
                  checked={Boolean(node.showImageAsNode)}
                  onChange={(e) => updateNodeFields(node.id, { showImageAsNode: e.target.checked })}
                  className="h-3.5 w-3.5 rounded accent-ink"
                />
              </label>

              {node.showImageAsNode && (
                <div className="space-y-1 px-0.5">
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>Image node size</span>
                    <span className="font-mono-tabular font-medium text-ink">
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
                    className="w-full accent-ink"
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
              className="min-w-0 flex-1 rounded-xl border border-hairline bg-canvas px-2.5 py-1.5 text-xs text-ink placeholder-muted focus:border-strong focus:bg-card focus:outline-none"
            />
            <label className="shrink-0 cursor-pointer rounded-xl border border-hairline bg-subtle px-3 py-1.5 text-[11px] font-medium text-ink transition-colors hover:bg-contrast hover:text-on-contrast">
              Upload
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (!file.type.startsWith("image/")) {
                    setUploadError("Please select a valid image file.");
                    return;
                  }
                  if (file.size > MAX_IMAGE_FILE_BYTES) {
                    setUploadError("Image must be 5 MB or smaller.");
                    return;
                  }
                  setUploadError(null);
                  void readAndDownscaleReferenceImage(file)
                    .then((dataUrl) => {
                      updateNodeFields(node.id, { imageUrl: dataUrl });
                    })
                    .catch(() => {
                      setUploadError("Failed to process that image file.");
                    });
                }}
              />
            </label>
          </div>
          {uploadError && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400">{uploadError}</p>
          )}
        </div>

        {/* Locked Explanation & Force Unlock */}
        {isLocked && (
          <div className="rounded-2xl border border-hairline bg-card p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
                <Lock className="h-3.5 w-3.5 text-muted" />
                <span>
                  Locked ({nodeEval.satisfiedPrereqCount} of {nodeEval.requiredPrereqCount}{" "}
                  prerequisites complete)
                </span>
              </div>
              <button
                type="button"
                onClick={() => updateNodeFields(node.id, { forceUnlocked: true })}
                className="shrink-0 rounded-lg border border-hairline bg-subtle px-2 py-1 text-[11px] font-medium text-ink hover:bg-contrast hover:text-on-contrast"
              >
                Bypass lock
              </button>
            </div>
            {upstreamPrereqs.length > 0 && (
              <ul className="mt-2.5 space-y-1">
                {upstreamPrereqs.map((pr) => (
                  <li key={pr.id} className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => selectNode(pr.id)}
                      className="truncate text-left text-body hover:text-ink hover:underline"
                    >
                      {pr.title}
                    </button>
                    <span
                      className={
                        pr.satisfied ? "font-medium text-ink" : "font-mono-tabular text-muted"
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
          <div className="flex items-center justify-between rounded-xl border border-hairline bg-subtle px-3 py-2 text-xs text-ink">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Unlock className="h-3.5 w-3.5 text-muted" />
              Prerequisites bypassed
            </span>
            <button
              type="button"
              onClick={() => updateNodeFields(node.id, { forceUnlocked: false })}
              className="text-[11px] underline hover:opacity-80"
            >
              Restore gate
            </button>
          </div>
        )}

        {/* Node Status & Resizable Node Size Slider */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="inspector-node-status"
              className="mb-1 block text-[11px] font-medium text-muted"
            >
              Status
            </label>
            <select
              id="inspector-node-status"
              disabled={isLocked}
              value={node.manualStatus}
              onChange={(e) => setNodeManualStatus(node.id, e.target.value as ManualStatus)}
              className="w-full rounded-xl border border-hairline bg-card px-2.5 py-1.5 text-[13px] text-ink focus:border-strong focus:outline-none disabled:opacity-45"
            >
              <option value="idle">Ready / Not started</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
              <option value="mastered">Mastered</option>
            </select>
          </div>

          <div className="flex flex-col justify-between">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <label htmlFor="inspector-node-size" className="font-medium text-muted">
                Node size
              </label>
              <div className="flex items-center gap-0.5">
                <input
                  id="inspector-node-size"
                  type="text"
                  inputMode="numeric"
                  value={nodeSizeDraft}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (!/^\d*$/.test(next)) return;
                    setNodeSizeDraft(next);
                    if (next === "") return;
                    const parsed = Number.parseInt(next, 10);
                    if (parsed >= 36 && parsed <= 140) {
                      updateNodeFields(node.id, { nodeSize: parsed });
                    }
                  }}
                  onBlur={() => {
                    const parsed = Number.parseInt(nodeSizeDraft, 10);
                    const committed = Number.isNaN(parsed)
                      ? getDefaultNodeDiameter(node.type)
                      : Math.max(36, Math.min(140, parsed));
                    setNodeSizeDraft(String(committed));
                    if (committed !== (node.nodeSize ?? getDefaultNodeDiameter(node.type))) {
                      updateNodeFields(node.id, { nodeSize: committed });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur();
                    }
                  }}
                  className="font-mono-tabular w-10 rounded-md border border-hairline bg-card px-1.5 py-0.5 text-right text-[11px] font-medium text-ink focus:border-strong focus:outline-none"
                />
                <span className="font-mono-tabular text-muted">px</span>
              </div>
            </div>
            <input
              type="range"
              aria-label="Node size slider"
              min={36}
              max={140}
              step={2}
              value={effectiveNodeSize}
              onChange={(e) => updateNodeFields(node.id, { nodeSize: Number(e.target.value) })}
              className="my-auto w-full accent-ink"
            />
          </div>
        </div>

        {/* Prerequisite Gate Logic (ALL / ANY / THRESHOLD) */}
        {upstreamPrereqs.length >= 2 && (
          <div className="rounded-2xl border border-hairline bg-card p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)]">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">
                Unlock rule ({upstreamPrereqs.length} prerequisites)
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-subtle p-1">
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
                  className={`rounded-lg py-1 text-[11px] font-medium ${
                    node.unlockMode === opt.mode
                      ? "bg-card text-ink shadow-xs dark:bg-hover"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {node.unlockMode === "THRESHOLD" && (
              <div className="mt-2.5 flex items-center justify-between text-xs text-body">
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
                  className="font-mono-tabular w-16 rounded-lg border border-hairline bg-canvas px-2 py-1 text-right text-ink"
                />
              </div>
            )}
          </div>
        )}

        {/* Finite Milestone Metric Section */}
        <div className="rounded-2xl border border-hairline bg-card p-3.5 shadow-[0_1px_3px_rgba(57,62,70,0.04)]">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">Milestone tracking</span>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-xl bg-subtle p-1">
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
                className={`rounded-lg py-1 text-[11px] font-medium ${
                  node.metricConfig.kind === tab.kind
                    ? "bg-card text-ink shadow-xs dark:bg-hover"
                    : "text-muted hover:text-ink"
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
                <span className="font-mono-tabular text-sm font-semibold text-ink">
                  {node.metricConfig.current} / {node.metricConfig.target}{" "}
                  <span className="font-normal text-muted">{node.metricConfig.unit}</span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => incrementNumericMetric(node.id, -1)}
                    className="btn-press flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink hover:bg-subtle disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => incrementNumericMetric(node.id, 1)}
                    className="btn-press font-mono-tabular h-7 rounded-lg bg-contrast px-2.5 text-[11px] font-medium text-on-contrast hover:bg-contrast-hover disabled:opacity-40"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => incrementNumericMetric(node.id, 5)}
                    className="btn-press font-mono-tabular h-7 rounded-lg border border-hairline bg-canvas px-2 text-[11px] text-ink hover:bg-subtle disabled:opacity-40"
                  >
                    +5
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="inspector-target-goal"
                    className="mb-1 block text-[11px] font-medium text-muted"
                  >
                    Target goal
                  </label>
                  <input
                    id="inspector-target-goal"
                    type="number"
                    min={1}
                    value={node.metricConfig.target}
                    onChange={(e) =>
                      updateNumericMetricConfig(node.id, {
                        target: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="font-mono-tabular w-full rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-xs text-ink focus:border-strong focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="inspector-target-unit"
                    className="mb-1 block text-[11px] font-medium text-muted"
                  >
                    Unit
                  </label>
                  <input
                    id="inspector-target-unit"
                    type="text"
                    value={node.metricConfig.unit}
                    onChange={(e) => updateNumericMetricConfig(node.id, { unit: e.target.value })}
                    placeholder="reps, pages..."
                    className="w-full rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-xs text-ink placeholder-muted focus:border-strong focus:outline-none"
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
                  className="flex items-center justify-between gap-2 rounded-lg bg-canvas px-2.5 py-1.5"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={item.completed}
                      onChange={() => toggleChecklistItem(node.id, item.id)}
                      className="h-3.5 w-3.5 rounded accent-ink"
                    />
                    <span
                      className={`truncate ${
                        item.completed ? "text-muted line-through" : "text-ink"
                      }`}
                    >
                      {item.label}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => removeChecklistItem(node.id, item.id)}
                    className="text-muted hover:text-red-500 dark:hover:text-red-400"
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
                  className="flex-1 rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-xs text-ink placeholder-muted focus:border-strong focus:bg-card focus:outline-none"
                />
                <button
                  type="submit"
                  className="btn-press rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-xs font-medium text-ink hover:bg-contrast hover:text-on-contrast"
                >
                  Add
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="inspector-notes" className="mb-1.5 block text-xs font-semibold text-ink">
            Notes
          </label>
          <textarea
            id="inspector-notes"
            rows={4}
            value={node.notesMd}
            onChange={(e) => updateNodeFields(node.id, { notesMd: e.target.value })}
            className="w-full rounded-2xl border border-hairline bg-card p-3 text-[13px] leading-relaxed text-ink focus:border-strong focus:outline-none"
          />
        </div>

        {/* Reference Links */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-ink">Reference links</span>
          {node.resources.length > 0 && (
            <div className="mb-2 space-y-1.5">
              {node.resources.map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-card px-2.5 py-1.5 text-xs"
                >
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium text-ink hover:underline"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0 text-muted" />
                    <span className="truncate">{res.title}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => removeResourceLink(node.id, res.id)}
                    className="text-muted hover:text-red-500 dark:hover:text-red-400"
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
              aria-label="Reference link name"
              value={newResTitle}
              onChange={(e) => setNewResTitle(e.target.value)}
              placeholder="Name"
              className="min-w-0 rounded-lg border border-hairline bg-card px-2 py-1 text-[11px] text-ink placeholder-muted focus:border-strong focus:outline-none"
            />
            <input
              type="text"
              aria-label="Reference link URL"
              value={newResUrl}
              onChange={(e) => setNewResUrl(e.target.value)}
              placeholder="https://..."
              className="min-w-0 rounded-lg border border-hairline bg-card px-2 py-1 text-[11px] text-ink placeholder-muted focus:border-strong focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Add reference link"
              className="btn-press rounded-lg border border-hairline bg-subtle px-2 text-[11px] text-ink hover:bg-contrast hover:text-on-contrast"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-end border-t border-hairline bg-panel/75 px-4 py-3">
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
          className="btn-press inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/60 dark:hover:text-red-400"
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
