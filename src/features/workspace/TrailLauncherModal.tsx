"use client";

import { STARTER_TEMPLATES } from "@/features/templates/starter-seeds";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Upload, X } from "lucide-react";
import { useRef, useState } from "react";

export function TrailLauncherModal() {
  const isLauncherOpen = useUiStore((s) => s.isLauncherOpen);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const createBoardFromTemplate = useBoardStore((s) => s.createBoardFromTemplate);
  const importBoardFromJson = useBoardStore((s) => s.importBoardFromJson);

  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isLauncherOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await importBoardFromJson(parsed);
    } catch {
      setImportError(
        "Could not read that file. Choose a valid .aptrail.json export and try again.",
      );
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div
      onClick={() => setLauncherOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#283042] bg-[#13161C] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#202532] px-6 py-4">
          <div>
            <h2 className="text-[17px] font-semibold text-[#ECEFF4]">Start a new skill trail</h2>
            <p className="mt-0.5 text-[12.5px] text-[#8E96A4]">
              Clone a curated progression map or import an existing{" "}
              <code className="font-mono-tabular text-[#C8D0DF]">.aptrail.json</code> file.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLauncherOpen(false)}
            className="rounded-lg p-1.5 text-[#7D8697] hover:bg-[#1C212E] hover:text-[#ECEFF4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-3 p-6 sm:grid-cols-2">
          {STARTER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.key}
              type="button"
              onClick={() => void createBoardFromTemplate(tpl.key)}
              className="flex flex-col justify-between rounded-xl border border-[#242B3A] bg-[#0F1218] p-4 text-left transition-colors hover:border-[#3B82F6] hover:bg-[#141923]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#7D8697]">
                  <span>{tpl.category}</span>
                  <span className="font-mono-tabular">{tpl.nodeCount} nodes</span>
                </div>
                <h3 className="mt-1.5 text-[14.5px] font-semibold text-[#ECEFF4]">{tpl.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#8E96A4]">{tpl.tagline}</p>
              </div>
              <div className="mt-3 text-[11.5px] font-medium text-[#60A5FA]">Create trail</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#202532] bg-[#0F1218] px-6 py-3.5">
          <div className="text-[12px] text-[#8E96A4]">
            {importError ? (
              <span className="text-red-400">{importError}</span>
            ) : (
              "All trails save locally in your browser immediately."
            )}
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3446] bg-[#181D27] px-3 py-1.5 text-[12.5px] font-medium text-[#ECEFF4] hover:border-[#60A5FA]"
            >
              <Upload className="h-3.5 w-3.5 text-[#60A5FA]" />
              Import .aptrail.json
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
