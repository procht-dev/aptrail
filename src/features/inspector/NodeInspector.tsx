"use client";

import { getNodeBreadcrumb } from "@/core/dag/graph-queries";
import type { ManualStatus, MetricConfig, NodeType, UnlockMode } from "@/core/dag/types";
import { isSatisfyingState } from "@/core/dag/unlock-engine";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { ExternalLink, GitBranchPlus, Lock, Minus, Plus, Trash2, Unlock, X } from "lucide-react";
import { useMemo, useState } from "react";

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
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const setInspectorOpen = useUiStore((s) => s.setInspectorOpen);
  const selectNode = useUiStore((s) => s.selectNode);

  const [newSubItemLabel, setNewSubItemLabel] = useState("");
  const [newResTitle, setNewResTitle] = useState("");
  const [newResUrl, setNewResUrl] = useState("");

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

  if (!isInspectorOpen || !node || !nodeEval) return null;

  const isLocked = nodeEval.computedState === "locked";

  return (
    <aside className="fixed inset-x-0 bottom-0 z-30 flex max-h-[80vh] flex-col rounded-t-2xl border-t border-[#283248] bg-[#0C1018]/96 shadow-2xl backdrop-blur-md md:static md:max-h-none md:w-[376px] md:shrink-0 md:rounded-none md:border-l md:border-t-0 md:border-[#1E2638] md:shadow-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#1E2638] px-4 py-3">
        <div className="min-w-0 pr-2">
          <p className="truncate text-[11.5px] text-[#7D8697]">
            {breadcrumb.length > 0 ? breadcrumb.join(" › ") : "Skill trail node"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInspectorOpen(false)}
          className="rounded-md p-1 text-[#7D8697] transition-colors hover:bg-[#1A2130] hover:text-[#ECEFF4]"
          title="Close inspector (Esc)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* Title & Summary */}
        <div className="space-y-2">
          <input
            type="text"
            value={node.title}
            onChange={(e) => updateNodeFields(node.id, { title: e.target.value })}
            placeholder="Milestone title"
            className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-[17px] font-semibold tracking-[-0.01em] text-[#ECEFF4] focus:border-[#3B82F6] focus:bg-[#0E1117] focus:outline-none"
          />
          <textarea
            rows={2}
            value={node.summary}
            onChange={(e) => updateNodeFields(node.id, { summary: e.target.value })}
            placeholder="Short objective or clear pass standard..."
            className="w-full resize-none rounded-lg border border-[#222836] bg-[#0E1117] px-2.5 py-2 text-[12.5px] leading-relaxed text-[#C8D0DF] placeholder-[#566072] focus:border-[#3B82F6] focus:outline-none"
          />
        </div>

        {/* Locked Explanation & Force Unlock */}
        {isLocked && (
          <div className="rounded-xl border border-[#2A3142] bg-[#0E1117] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#C8D0DF]">
                <Lock className="h-3.5 w-3.5 text-[#8E96A4]" />
                <span>
                  Locked ({nodeEval.satisfiedPrereqCount} of {nodeEval.requiredPrereqCount}{" "}
                  prerequisites complete)
                </span>
              </div>
              <button
                type="button"
                onClick={() => updateNodeFields(node.id, { forceUnlocked: true })}
                className="shrink-0 rounded-md border border-[#313A4E] bg-[#181D27] px-2 py-1 text-[11px] text-[#93C5FD] hover:border-[#3B82F6]"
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
                      className="truncate text-left text-[#8E96A4] hover:text-[#ECEFF4] hover:underline"
                    >
                      {pr.title}
                    </button>
                    <span
                      className={
                        pr.satisfied ? "text-[#10B981]" : "font-mono-tabular text-[#687285]"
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
          <div className="flex items-center justify-between rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/10 px-3 py-2 text-[12px] text-[#BFDBFE]">
            <span className="inline-flex items-center gap-1.5">
              <Unlock className="h-3.5 w-3.5" />
              Prerequisites manually bypassed
            </span>
            <button
              type="button"
              onClick={() => updateNodeFields(node.id, { forceUnlocked: false })}
              className="text-[11.5px] underline hover:text-white"
            >
              Restore gate
            </button>
          </div>
        )}

        {/* Node Status & Tier Controls */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-[11.5px] text-[#8E96A4]">Status</label>
            <select
              disabled={isLocked}
              value={node.manualStatus}
              onChange={(e) => setNodeManualStatus(node.id, e.target.value as ManualStatus)}
              className="w-full rounded-lg border border-[#252B3A] bg-[#0E1117] px-2.5 py-1.5 text-[12.5px] text-[#ECEFF4] focus:border-[#3B82F6] focus:outline-none disabled:opacity-45"
            >
              <option value="idle">Ready / Not started</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
              <option value="mastered">Mastered</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11.5px] text-[#8E96A4]">Node tier</label>
            <select
              value={node.type}
              onChange={(e) => updateNodeFields(node.id, { type: e.target.value as NodeType })}
              className="w-full rounded-lg border border-[#252B3A] bg-[#0E1117] px-2.5 py-1.5 text-[12.5px] text-[#ECEFF4] focus:border-[#3B82F6] focus:outline-none"
            >
              <option value="root">Root foundation</option>
              <option value="domain">Domain branch</option>
              <option value="skill">Skill step</option>
              <option value="milestone">Major milestone</option>
            </select>
          </div>
        </div>

        {/* Prerequisite Gate Logic (ALL / ANY / THRESHOLD) */}
        {upstreamPrereqs.length >= 2 && (
          <div className="rounded-xl border border-[#222836] bg-[#0E1117] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#C8D0DF]">
                Unlock rule ({upstreamPrereqs.length} prerequisites)
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#151923] p-1">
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
                  className={`rounded-md py-1 text-[11.5px] font-medium transition-colors ${
                    node.unlockMode === opt.mode
                      ? "bg-[#242C3D] text-[#ECEFF4] shadow-sm"
                      : "text-[#7D8697] hover:text-[#C8D0DF]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {node.unlockMode === "THRESHOLD" && (
              <div className="mt-2.5 flex items-center justify-between text-[12px] text-[#9BA4B5]">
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
                  className="font-mono-tabular w-16 rounded border border-[#2B3244] bg-[#13161C] px-2 py-1 text-right text-[#ECEFF4]"
                />
              </div>
            )}
          </div>
        )}

        {/* Finite Milestone Metric Section */}
        <div className="rounded-xl border border-[#222836] bg-[#0E1117] p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#C8D0DF]">Milestone tracking</span>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#151923] p-1">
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
                className={`rounded-md py-1 text-[11.5px] font-medium transition-colors ${
                  node.metricConfig.kind === tab.kind
                    ? "bg-[#242C3D] text-[#ECEFF4]"
                    : "text-[#7D8697] hover:text-[#C8D0DF]"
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
                <span className="font-mono-tabular text-[14px] font-semibold text-[#ECEFF4]">
                  {node.metricConfig.current} / {node.metricConfig.target}{" "}
                  <span className="font-normal text-[#8E96A4]">{node.metricConfig.unit}</span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => incrementNumericMetric(node.id, -1)}
                    className="flex h-7 w-7 items-center justify-center rounded border border-[#2B3244] bg-[#161A23] text-[#C8D0DF] hover:bg-[#1F2533] disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => incrementNumericMetric(node.id, 1)}
                    className="font-mono-tabular h-7 rounded border border-[#3B82F6]/45 bg-[#3B82F6]/15 px-2 text-[11.5px] text-[#93C5FD] hover:bg-[#3B82F6]/25 disabled:opacity-40"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => incrementNumericMetric(node.id, 5)}
                    className="font-mono-tabular h-7 rounded border border-[#2B3244] bg-[#161A23] px-2 text-[11.5px] text-[#C8D0DF] hover:bg-[#1F2533] disabled:opacity-40"
                  >
                    +5
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-[#7D8697]">Target goal</label>
                  <input
                    type="number"
                    min={1}
                    value={node.metricConfig.target}
                    onChange={(e) =>
                      updateNumericMetricConfig(node.id, {
                        target: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="font-mono-tabular w-full rounded border border-[#262D3E] bg-[#13161C] px-2 py-1 text-[12px] text-[#ECEFF4]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#7D8697]">Unit</label>
                  <input
                    type="text"
                    value={node.metricConfig.unit}
                    onChange={(e) => updateNumericMetricConfig(node.id, { unit: e.target.value })}
                    placeholder="reps, pages..."
                    className="w-full rounded border border-[#262D3E] bg-[#13161C] px-2 py-1 text-[12px] text-[#ECEFF4]"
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
                  className="flex items-center justify-between gap-2 rounded-md bg-[#141821] px-2.5 py-1.5"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-[12.5px]">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={item.completed}
                      onChange={() => toggleChecklistItem(node.id, item.id)}
                      className="h-3.5 w-3.5 rounded accent-[#10B981]"
                    />
                    <span
                      className={`truncate ${
                        item.completed ? "text-[#6D7688] line-through" : "text-[#D8DEE9]"
                      }`}
                    >
                      {item.label}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => removeChecklistItem(node.id, item.id)}
                    className="text-[#5E6778] hover:text-red-400"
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
                  placeholder="Add sub-milestone..."
                  className="flex-1 rounded border border-[#262D3E] bg-[#13161C] px-2.5 py-1 text-[12px] text-[#ECEFF4] placeholder-[#586173] focus:border-[#3B82F6] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded border border-[#2D3548] bg-[#191E2A] px-2.5 py-1 text-[12px] text-[#ECEFF4] hover:border-[#3B82F6]"
                >
                  Add
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Notes */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[#C8D0DF]">
            Field notes & cues
          </label>
          <textarea
            rows={4}
            value={node.notesMd}
            onChange={(e) => updateNodeFields(node.id, { notesMd: e.target.value })}
            placeholder="Form cues, study notes, benchmark weights, or personal reflections..."
            className="w-full rounded-xl border border-[#222836] bg-[#0E1117] p-3 text-[12.5px] leading-relaxed text-[#D8DEE9] placeholder-[#566072] focus:border-[#3B82F6] focus:outline-none"
          />
        </div>

        {/* Reference Links */}
        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[#C8D0DF]">
            Reference links
          </label>
          {node.resources.length > 0 && (
            <div className="mb-2 space-y-1.5">
              {node.resources.map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#222836] bg-[#0E1117] px-2.5 py-1.5 text-[12px]"
                >
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-w-0 items-center gap-1.5 truncate text-[#60A5FA] hover:underline"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    <span className="truncate">{res.title}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => removeResourceLink(node.id, res.id)}
                    className="text-[#5E6778] hover:text-red-400"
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
              placeholder="Label"
              className="min-w-0 rounded border border-[#242B3A] bg-[#0E1117] px-2 py-1 text-[11.5px] text-[#ECEFF4] placeholder-[#566072]"
            />
            <input
              type="text"
              value={newResUrl}
              onChange={(e) => setNewResUrl(e.target.value)}
              placeholder="https://..."
              className="min-w-0 rounded border border-[#242B3A] bg-[#0E1117] px-2 py-1 text-[11.5px] text-[#ECEFF4] placeholder-[#566072]"
            />
            <button
              type="submit"
              className="rounded border border-[#2D3548] bg-[#191E2A] px-2 text-[11.5px] text-[#ECEFF4] hover:border-[#3B82F6]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between border-t border-[#202532] bg-[#101319] px-4 py-3">
        <button
          type="button"
          onClick={() => spawnChildNode(node.id)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3346] bg-[#181D27] px-3 py-1.5 text-[12px] font-medium text-[#ECEFF4] hover:border-[#3B82F6]"
        >
          <GitBranchPlus className="h-3.5 w-3.5 text-[#60A5FA]" />
          Branch child skill
        </button>

        <button
          type="button"
          onClick={() => deleteNode(node.id)}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] text-[#8E96A4] hover:bg-red-950/40 hover:text-red-300"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </button>
      </div>
    </aside>
  );
}
