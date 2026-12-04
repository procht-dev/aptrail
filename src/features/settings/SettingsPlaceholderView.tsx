"use client";

import { useUiStore } from "@/store/ui-store";
import { ArrowLeft, Settings } from "lucide-react";

export function SettingsPlaceholderView() {
  const setActiveView = useUiStore((s) => s.setActiveView);

  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto bg-canvas p-6 transition-colors duration-200">
      <div className="w-full max-w-md rounded-2xl border border-ink/12 bg-card p-7 text-center shadow-[0_12px_36px_rgba(0,0,0,0.08)] dark:bg-panel dark:shadow-[0_18px_46px_rgba(0,0,0,0.45)]">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-ink/10 bg-subtle text-ink">
          <Settings className="h-5 w-5" />
        </div>

        <h1 className="mt-4 text-lg font-semibold tracking-[-0.015em] text-ink">Settings</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          Workspace preferences, keyboard shortcuts, and storage options will be added here soon.
        </p>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setActiveView("canvas")}
            className="btn-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-contrast px-4 py-2 text-xs font-medium text-on-contrast shadow-xs hover:bg-contrast-hover"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to map</span>
          </button>
        </div>
      </div>
    </div>
  );
}
