"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-canvas p-6 text-ink">
      <div className="w-full max-w-md rounded-2xl border border-ink/12 bg-card p-7 text-center shadow-[0_16px_42px_rgba(0,0,0,0.14)] dark:bg-panel dark:shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-lg font-semibold tracking-[-0.015em]">Something went wrong</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-body">
          {error.message || "An unexpected error occurred in the workspace."}
        </p>
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-contrast px-4 py-2 text-xs font-medium text-on-contrast hover:bg-contrast-hover"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Try again</span>
          </button>
        </div>
      </div>
    </div>
  );
}
