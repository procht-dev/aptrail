"use client";

import { ModalDialog } from "@/components/ui/ModalDialog";
import { useUiStore } from "@/store/ui-store";
import { AlertTriangle, X } from "lucide-react";
import { useState } from "react";

export function ConfirmDialog() {
  const confirmDialog = useUiStore((s) => s.confirmDialog);
  const closeConfirm = useUiStore((s) => s.closeConfirm);
  const [isBusy, setIsBusy] = useState(false);

  const handleConfirm = async () => {
    if (!confirmDialog || isBusy) return;
    setIsBusy(true);
    try {
      await confirmDialog.onConfirm();
      closeConfirm();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <ModalDialog
      isOpen={Boolean(confirmDialog)}
      onClose={closeConfirm}
      titleId="confirm-dialog-title"
      maxWidthClass="max-w-sm"
      backdropZIndexClass="z-[60]"
      disableEscape={isBusy}
    >
      {confirmDialog && (
        <>
          <div className="flex items-start justify-between gap-3 px-5 pt-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
              <h2
                id="confirm-dialog-title"
                className="text-sm font-semibold tracking-[-0.01em] text-ink"
              >
                {confirmDialog.title}
              </h2>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={closeConfirm}
              aria-label="Close confirmation dialog"
              className="btn-press rounded-lg p-1 text-muted hover:bg-hover hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="px-5 pt-3 text-[13px] leading-relaxed text-body">
            {confirmDialog.description}
          </p>

          <div className="mt-5 flex items-center justify-end gap-2 border-t border-hairline bg-subtle px-5 py-3">
            <button
              type="button"
              disabled={isBusy}
              onClick={closeConfirm}
              className="btn-press rounded-xl px-3.5 py-1.5 text-xs font-medium text-muted hover:bg-hover hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleConfirm()}
              className="btn-press rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-red-700 disabled:opacity-50 dark:bg-red-500 dark:hover:bg-red-600"
            >
              {confirmDialog.confirmLabel ?? "Delete"}
            </button>
          </div>
        </>
      )}
    </ModalDialog>
  );
}
