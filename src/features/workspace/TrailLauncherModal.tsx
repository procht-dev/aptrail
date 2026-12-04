"use client";

import { ModalDialog } from "@/components/ui/ModalDialog";
import type { StarterTemplateMeta } from "@/features/templates/starter-seeds";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function TrailLauncherModal() {
  const isLauncherOpen = useUiStore((s) => s.isLauncherOpen);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const createBoardFromTemplate = useBoardStore((s) => s.createBoardFromTemplate);
  const importBoardFromJson = useBoardStore((s) => s.importBoardFromJson);

  const [templates, setTemplates] = useState<readonly StarterTemplateMeta[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLauncherOpen || templates.length > 0) return;
    let active = true;
    void import("@/features/templates/starter-seeds").then((mod) => {
      if (active) setTemplates(mod.STARTER_TEMPLATES);
    });
    return () => {
      active = false;
    };
  }, [isLauncherOpen, templates.length]);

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
    <ModalDialog
      isOpen={isLauncherOpen}
      onClose={() => setLauncherOpen(false)}
      titleId="trail-launcher-title"
      maxWidthClass="max-w-2xl"
    >
      <div className="flex items-center justify-between border-b border-hairline px-6 py-4">
        <div>
          <h2
            id="trail-launcher-title"
            className="text-base font-semibold tracking-[-0.015em] text-ink"
          >
            Start from a template or import
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Clone a curated progression map or import an existing{" "}
            <code className="font-mono-tabular rounded bg-panel px-1.5 py-0.5 text-ink dark:bg-subtle">
              .aptrail.json
            </code>{" "}
            file.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLauncherOpen(false)}
          aria-label="Close launcher"
          className="btn-press rounded-lg p-1.5 text-muted hover:bg-hover hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid gap-3 p-6 sm:grid-cols-2">
        {templates.map((tpl) => (
          <button
            key={tpl.key}
            type="button"
            onClick={() => void createBoardFromTemplate(tpl.key)}
            className="btn-press flex flex-col justify-between rounded-2xl border border-ink/10 bg-subtle p-4 text-left shadow-xs hover:-translate-y-0.5 hover:border-ink/25 hover:bg-card hover:shadow-md dark:hover:bg-card"
          >
            <div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-muted">
                <span>{tpl.category}</span>
                <span className="font-mono-tabular">{tpl.nodeCount} nodes</span>
              </div>
              <h3 className="mt-1.5 text-sm font-semibold text-ink">{tpl.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-body">{tpl.tagline}</p>
            </div>
            <div className="mt-3 text-xs font-semibold text-ink">Create map →</div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-subtle px-6 py-3.5">
        <div className="text-xs text-muted">
          {importError ? (
            <span className="font-medium text-red-600 dark:text-red-400">{importError}</span>
          ) : (
            "All maps save locally right away."
          )}
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            aria-label="Import .aptrail.json file"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-ink/15 bg-card px-3.5 py-1.5 text-xs font-medium text-ink shadow-xs hover:bg-contrast hover:text-on-contrast dark:bg-panel"
          >
            <Upload className="h-3.5 w-3.5" />
            Import .aptrail.json
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
