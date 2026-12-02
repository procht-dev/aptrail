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
      className="animate-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-[#393E46]/28 p-4 backdrop-blur-[3px] dark:bg-black/55"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-enter w-full max-w-2xl overflow-hidden rounded-2xl border border-[#393E46]/12 bg-white shadow-[0_24px_60px_rgba(57,62,70,0.18),0_4px_14px_rgba(57,62,70,0.08)] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:shadow-[0_28px_70px_rgba(0,0,0,0.62)]"
      >
        <div className="flex items-center justify-between border-b border-[#EEEEEE] px-6 py-4 dark:border-[#393E46]">
          <div>
            <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[#393E46] dark:text-[#F7F7F7]">
              Start from a template or import
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#929AAB]">
              Clone a curated progression map or import an existing{" "}
              <code className="font-mono-tabular rounded bg-[#EEEEEE] px-1.5 py-0.5 text-[#393E46] dark:bg-[#22252A] dark:text-[#F7F7F7]">
                .aptrail.json
              </code>{" "}
              file.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLauncherOpen(false)}
            className="rounded-lg p-1.5 text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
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
              className="flex flex-col justify-between rounded-2xl border border-[#393E46]/10 bg-[#F7F7F7] p-4 text-left shadow-[0_1px_3px_rgba(57,62,70,0.04)] hover:-translate-y-0.5 hover:border-[#393E46]/25 hover:bg-white hover:shadow-[0_8px_22px_rgba(57,62,70,0.09)] dark:border-[#F7F7F7]/10 dark:bg-[#22252A] dark:hover:border-[#F7F7F7]/25 dark:hover:bg-[#323740]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#929AAB]">
                  <span>{tpl.category}</span>
                  <span className="font-mono-tabular">{tpl.nodeCount} nodes</span>
                </div>
                <h3 className="mt-1.5 text-[14.5px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
                  {tpl.title}
                </h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#646B77] dark:text-[#C5CBD6]">
                  {tpl.tagline}
                </p>
              </div>
              <div className="mt-3 text-[11.5px] font-semibold text-[#393E46] dark:text-[#EEEEEE]">
                Create trail →
              </div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEEEEE] bg-[#F7F7F7] px-6 py-3.5 dark:border-[#393E46] dark:bg-[#22252A]">
          <div className="text-[12px] text-[#929AAB]">
            {importError ? (
              <span className="font-medium text-red-600 dark:text-red-400">{importError}</span>
            ) : (
              "All trails save locally right away."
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#393E46]/15 bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#393E46] shadow-xs hover:bg-[#393E46] hover:text-[#F7F7F7] dark:border-[#F7F7F7]/15 dark:bg-[#2B2F36] dark:text-[#F7F7F7] dark:hover:bg-[#EEEEEE] dark:hover:text-[#22252A]"
            >
              <Upload className="h-3.5 w-3.5" />
              Import .aptrail.json
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
