"use client";

import type { TextBoxFontSize, TrailTextBox } from "@/core/dag/types";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import type { Node, NodeProps } from "@xyflow/react";
import { Pencil, X } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";

export interface TextBoxFlowNodeData extends Record<string, unknown> {
  textBox: TrailTextBox;
}

export type TextBoxFlowNode = Node<TextBoxFlowNodeData, "textBoxNode">;

const FONT_SIZE_CLASSES: Record<TextBoxFontSize, string> = {
  sm: "text-xs leading-relaxed",
  md: "text-sm leading-relaxed",
  lg: "text-lg font-medium leading-snug tracking-[-0.01em]",
};

function TextBoxCardComponent({ data, selected }: NodeProps<TextBoxFlowNode>) {
  const { textBox } = data;
  const updateTextBox = useBoardStore((s) => s.updateTextBox);
  const deleteTextBox = useBoardStore((s) => s.deleteTextBox);

  const isEditMode = useUiStore((s) => s.isEditMode);
  const editingTextBoxId = useUiStore((s) => s.editingTextBoxId);
  const setEditingTextBoxId = useUiStore((s) => s.setEditingTextBoxId);

  const isInlineEditing = isEditMode && editingTextBoxId === textBox.id;
  const [draft, setDraft] = useState(textBox.text);
  const [liveSize, setLiveSize] = useState<{ width: number; height?: number } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => dragCleanupRef.current?.(), []);

  useEffect(() => {
    if (!isInlineEditing) {
      setDraft(textBox.text);
    }
  }, [textBox.text, isInlineEditing]);

  useEffect(() => {
    if (isInlineEditing) {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
  }, [isInlineEditing]);

  const commitText = () => {
    const nextText = draft;
    if (nextText !== textBox.text) {
      updateTextBox(textBox.id, { text: nextText }, { recordUndo: true });
    }
    if (editingTextBoxId === textBox.id) {
      setEditingTextBoxId(null);
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = textBox.width;
    const startHeight = textBox.height ?? 0;

    let latestWidth = startWidth;
    let latestHeight = startHeight;

    const onMove = (ev: PointerEvent) => {
      latestWidth = Math.round(Math.max(100, Math.min(720, startWidth + (ev.clientX - startX))));
      if (startHeight > 0 || Math.abs(ev.clientY - startY) > 8) {
        const baseH = startHeight > 0 ? startHeight : 72;
        latestHeight = Math.round(Math.max(44, Math.min(500, baseH + (ev.clientY - startY))));
      }
      setLiveSize({
        width: latestWidth,
        ...(latestHeight > 0 ? { height: latestHeight } : {}),
      });
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cleanup);
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
      setLiveSize(null);
    };

    const onUp = () => {
      cleanup();
      if (latestWidth !== startWidth || latestHeight !== startHeight) {
        updateTextBox(
          textBox.id,
          {
            width: latestWidth,
            ...(latestHeight > 0 ? { height: latestHeight } : {}),
          },
          { recordUndo: true },
        );
      }
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    window.addEventListener("pointercancel", cleanup, { once: true });
  };

  const fontSize: TextBoxFontSize = textBox.fontSize ?? "md";
  const fontClass = FONT_SIZE_CLASSES[fontSize];
  const displayWidth = liveSize?.width ?? textBox.width;
  const displayHeight = liveSize?.height ?? textBox.height;

  return (
    <div
      style={{
        width: displayWidth,
        minHeight: displayHeight ?? undefined,
      }}
      onDoubleClick={(e) => {
        if (!isEditMode) return;
        e.stopPropagation();
        setEditingTextBoxId(textBox.id);
      }}
      className={`group relative rounded-xl transition-[border-color,background-color,box-shadow] duration-150 ${
        isEditMode
          ? isInlineEditing
            ? "border border-ink/45 bg-card/95 p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)] dark:bg-panel/95 dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
            : selected
              ? "border border-ink/45 bg-card/88 p-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.10)] ring-2 ring-ink/18 dark:bg-panel/88"
              : "border border-dashed border-ink/25 bg-card/65 p-2.5 hover:border-ink/45 hover:bg-card/85 dark:bg-panel/65 dark:hover:bg-panel/85"
          : "border border-transparent bg-transparent p-2.5"
      }`}
    >
      {/* Compact Toolbar in Edit Mode */}
      {isEditMode && selected && !isInlineEditing && (
        <div className="nodrag nopan absolute -top-9 left-0 z-20 flex items-center gap-1 rounded-xl border border-ink/12 bg-card/96 px-1.5 py-1 shadow-md backdrop-blur-md dark:bg-panel/96">
          {(["sm", "md", "lg"] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                updateTextBox(textBox.id, { fontSize: sz }, { recordUndo: true });
              }}
              className={`btn-press rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase transition-colors ${
                fontSize === sz
                  ? "bg-contrast text-on-contrast"
                  : "text-muted hover:bg-hover hover:text-ink"
              }`}
              title={`Font size ${sz.toUpperCase()}`}
            >
              {sz}
            </button>
          ))}
          <div className="mx-0.5 h-3.5 w-[1px] bg-ink/12" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEditingTextBoxId(textBox.id);
            }}
            title="Edit text (Double-click)"
            className="btn-press rounded-md p-1 text-muted hover:bg-hover hover:text-ink"
          >
            <Pencil className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteTextBox(textBox.id);
            }}
            title="Delete text box"
            className="btn-press rounded-md p-1 text-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/60 dark:hover:text-red-400"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {isInlineEditing ? (
        <textarea
          ref={textareaRef}
          value={draft}
          rows={Math.max(2, draft.split("\n").length)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              commitText();
            }
          }}
          placeholder="Type text..."
          className={`nodrag nopan w-full resize-none bg-transparent text-ink placeholder-muted focus:outline-none ${fontClass}`}
        />
      ) : (
        <div className={`whitespace-pre-wrap break-words text-ink select-none ${fontClass}`}>
          {textBox.text.length > 0 ? (
            textBox.text
          ) : (
            <span className="text-muted italic">Empty text</span>
          )}
        </div>
      )}

      {isEditMode && (
        <button
          type="button"
          onPointerDown={handleResizePointerDown}
          title="Drag to resize text box"
          className="nodrag nopan absolute bottom-1 right-1 h-3 w-3 cursor-nwse-resize rounded-xs border border-ink/25 bg-card/85 opacity-0 shadow-xs transition-opacity group-hover:opacity-100 dark:bg-panel/85"
        />
      )}
    </div>
  );
}

export const TextBoxCard = memo(TextBoxCardComponent);
