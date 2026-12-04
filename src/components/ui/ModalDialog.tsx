"use client";

import { useEffect, useRef } from "react";

interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  titleId: string;
  maxWidthClass?: string;
  backdropZIndexClass?: string;
  backdropPaddingClass?: string;
  disableEscape?: boolean;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ModalDialog({
  isOpen,
  onClose,
  titleId,
  maxWidthClass = "max-w-md",
  backdropZIndexClass = "z-50",
  backdropPaddingClass = "items-center p-4",
  disableEscape = false,
  children,
}: ModalDialogProps) {
  const panelRef = useRef<HTMLDialogElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const panel = panelRef.current;
    if (panel) {
      const focusables = panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      const firstFocusable = focusables[0] ?? panel;
      if (!panel.contains(document.activeElement)) {
        firstFocusable.focus();
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !disableEscape) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !panelRef.current.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !panelRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose, disableEscape]);

  if (!isOpen) return null;

  return (
    <div
      className={`animate-backdrop-fade fixed inset-0 ${backdropZIndexClass} flex justify-center bg-ink/30 backdrop-blur-[3px] dark:bg-black/60 ${backdropPaddingClass}`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close dialog"
        onClick={() => {
          if (!disableEscape) onClose();
        }}
        className="fixed inset-0 cursor-default bg-transparent focus:outline-none"
      />
      <dialog
        open
        ref={panelRef}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`animate-modal-enter relative z-10 m-0 w-full ${maxWidthClass} overflow-hidden rounded-2xl border border-ink/12 bg-card p-0 text-ink shadow-[0_24px_60px_rgba(0,0,0,0.22)] focus:outline-none dark:bg-panel`}
      >
        {children}
      </dialog>
    </div>
  );
}
