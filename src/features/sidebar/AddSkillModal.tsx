"use client";

import type { MetricConfig, NodeType } from "@/core/dag/types";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Plus, X } from "lucide-react";
import { useEffect, useState } from "react";

export function AddSkillModal() {
  const isOpen = useUiStore((s) => s.isAddSkillModalOpen);
  const setAddSkillModalOpen = useUiStore((s) => s.setAddSkillModalOpen);
  const selectedNodeId = useUiStore((s) => s.selectedNodeId);
  const requestLocateOnCanvas = useUiStore((s) => s.requestLocateOnCanvas);

  const nodes = useBoardStore((s) => s.nodes);
  const addSkillWithOptions = useBoardStore((s) => s.addSkillWithOptions);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [type, setType] = useState<NodeType>("skill");
  const [parentNodeId, setParentNodeId] = useState<string>("");
  const [metricKind, setMetricKind] = useState<MetricConfig["kind"]>("boolean");
  const [target, setTarget] = useState(10);
  const [unit, setUnit] = useState("reps");

  useEffect(() => {
    if (isOpen) {
      setTitle("");
      setSummary("");
      setType("skill");
      setParentNodeId(selectedNodeId ?? nodes[0]?.id ?? "");
      setMetricKind("boolean");
      setTarget(10);
      setUnit("reps");
    }
  }, [isOpen, selectedNodeId, nodes]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const newId = addSkillWithOptions({
      title: title.trim(),
      summary: summary.trim(),
      type,
      parentNodeId: parentNodeId || null,
      metricConfig:
        metricKind === "numeric"
          ? { kind: "numeric", current: 0, target: Math.max(1, target), unit: unit.trim() }
          : metricKind === "checklist"
            ? { kind: "checklist", items: [] }
            : { kind: "boolean" },
    });

    setAddSkillModalOpen(false);
    if (newId) {
      requestLocateOnCanvas(newId);
    }
  };

  return (
    <div
      onClick={() => setAddSkillModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4 backdrop-blur-[3px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#2C374F] bg-[#0F131D] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#1E2638] px-5 py-4">
          <h2 className="text-[16px] font-semibold text-white">Add skill to trail</h2>
          <button
            type="button"
            onClick={() => setAddSkillModalOpen(false)}
            className="rounded-lg p-1 text-[#7D8697] hover:bg-[#1A2130] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#CBD5E1]">Skill title</label>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Archer Push-ups"
              className="w-full rounded-lg border border-[#283248] bg-[#090C13] px-3 py-2 text-[13.5px] text-white placeholder-[#58637A] focus:border-[#60A5FA] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#CBD5E1]">
              Description / pass standard (optional)
            </label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="e.g., 3x6 controlled reps per arm"
              className="w-full rounded-lg border border-[#283248] bg-[#090C13] px-3 py-2 text-[13px] text-[#E2E8F0] placeholder-[#58637A] focus:border-[#60A5FA] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#CBD5E1]">
                Prerequisite skill
              </label>
              <select
                value={parentNodeId}
                onChange={(e) => setParentNodeId(e.target.value)}
                className="w-full rounded-lg border border-[#283248] bg-[#090C13] px-2.5 py-2 text-[12.5px] text-white focus:border-[#60A5FA] focus:outline-none"
              >
                <option value="">None (Standalone root)</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#CBD5E1]">
                Skill tier
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as NodeType)}
                className="w-full rounded-lg border border-[#283248] bg-[#090C13] px-2.5 py-2 text-[12.5px] text-white focus:border-[#60A5FA] focus:outline-none"
              >
                <option value="skill">Skill step</option>
                <option value="domain">Domain branch</option>
                <option value="milestone">Major milestone</option>
                <option value="root">Root foundation</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#CBD5E1]">
              Completion format
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMetricKind("boolean")}
                className={`rounded-lg border py-1.5 text-[12px] font-medium ${
                  metricKind === "boolean"
                    ? "border-[#60A5FA] bg-[#3B82F6]/15 text-white"
                    : "border-[#252E42] bg-[#090C13] text-[#8E96A4]"
                }`}
              >
                Single milestone
              </button>
              <button
                type="button"
                onClick={() => setMetricKind("numeric")}
                className={`rounded-lg border py-1.5 text-[12px] font-medium ${
                  metricKind === "numeric"
                    ? "border-[#60A5FA] bg-[#3B82F6]/15 text-white"
                    : "border-[#252E42] bg-[#090C13] text-[#8E96A4]"
                }`}
              >
                Target count (reps / units)
              </button>
            </div>

            {metricKind === "numeric" && (
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  value={target}
                  onChange={(e) => setTarget(Number(e.target.value) || 1)}
                  placeholder="Target"
                  className="font-mono-tabular rounded-lg border border-[#283248] bg-[#090C13] px-2.5 py-1.5 text-[12.5px] text-white"
                />
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Unit (reps, hrs)"
                  className="rounded-lg border border-[#283248] bg-[#090C13] px-2.5 py-1.5 text-[12.5px] text-white"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddSkillModalOpen(false)}
              className="rounded-lg px-3.5 py-2 text-[12.5px] text-[#94A3B8] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#2563EB]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create & view skill
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
