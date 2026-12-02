"use client";

import { useUiStore } from "@/store/ui-store";
import { AlertTriangle, X } from "lucide-react";
import { useState } from "react";

export function ConfirmDialog() {
  const confirmDialog = useUiStore((s) => s.confirmDialog);
  const closeConfirm = useUiStore((s) => s.closeConfirm);
  const [isBusy, setIsBusy] = useState(false);

  if (!confirmDialog) return null;

  const handleConfirm = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await confirmDialog.onConfirm();
      closeConfirm();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      onClick={() => !isBusy && closeConfirm()}
      className="animate-backdrop-fade fixed inset-0 z-[60] flex items-center justify-center bg-[#393E46]/30 p-4 backdrop-blur-[3px] dark:bg-black/60"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-enter w-full max-w-sm overflow-hidden rounded-2xl border border-[#393E46]/12 bg-white shadow-[0_24px_60px_rgba(57,62,70,0.20),0_4px_14px_rgba(57,62,70,0.08)] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36] dark:shadow-[0_28px_70px_rgba(0,0,0,0.65)]"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#393E46] dark:text-[#F7F7F7]">
              {confirmDialog.title}
            </h2>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={closeConfirm}
            className="rounded-lg p-1 text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="px-5 pt-3 text-[13px] leading-relaxed text-[#646B77] dark:text-[#C5CBD6]">
          {confirmDialog.description}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#EEEEEE] bg-[#F7F7F7] px-5 py-3 dark:border-[#393E46] dark:bg-[#22252A]">
          <button
            type="button"
            disabled={isBusy}
            onClick={closeConfirm}
            className="rounded-xl px-3.5 py-1.5 text-[12.5px] font-medium text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleConfirm()}
            className="rounded-xl bg-red-600 px-3.5 py-1.5 text-[12.5px] font-medium text-white shadow-xs hover:bg-red-700 disabled:opacity-50 dark:bg-red-500 dark:hover:bg-red-600"
          >
            {confirmDialog.confirmLabel ?? "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}
