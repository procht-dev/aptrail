"use client";

import { ModalDialog } from "@/components/ui/ModalDialog";
import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface ImageCropModalProps {
  imageSrc: string | null;
  mode: "icon" | "reference";
  onClose: () => void;
  onApply: (croppedDataUrl: string) => void;
}

interface CropRect {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  w: number; // 0..1 normalized
  h: number; // 0..1 normalized
}

type CropAction = "move" | "nw" | "ne" | "sw" | "se";
type CropCorner = Exclude<CropAction, "move">;

const CORNER_LABELS: Record<CropCorner, string> = {
  nw: "Resize top-left crop corner",
  ne: "Resize top-right crop corner",
  sw: "Resize bottom-left crop corner",
  se: "Resize bottom-right crop corner",
};

function computeUpdatedCrop(
  startCrop: CropRect,
  action: CropAction,
  dx: number,
  dy: number,
  mode: "icon" | "reference",
  aspect: number,
): CropRect {
  if (action === "move") {
    return {
      ...startCrop,
      x: Math.max(0, Math.min(1 - startCrop.w, startCrop.x + dx)),
      y: Math.max(0, Math.min(1 - startCrop.h, startCrop.y + dy)),
    };
  }

  const minFrac = 0.12;
  let nx = startCrop.x;
  let ny = startCrop.y;
  let nw = startCrop.w;
  let nh = startCrop.h;

  if (action.includes("e")) {
    nw = Math.max(minFrac, Math.min(1 - startCrop.x, startCrop.w + dx));
  }
  if (action.includes("s")) {
    nh = Math.max(minFrac, Math.min(1 - startCrop.y, startCrop.h + dy));
  }
  if (action.includes("w")) {
    const maxDx = startCrop.w - minFrac;
    const clampedDx = Math.max(-startCrop.x, Math.min(maxDx, dx));
    nx = startCrop.x + clampedDx;
    nw = startCrop.w - clampedDx;
  }
  if (action.includes("n")) {
    const maxDy = startCrop.h - minFrac;
    const clampedDy = Math.max(-startCrop.y, Math.min(maxDy, dy));
    ny = startCrop.y + clampedDy;
    nh = startCrop.h - clampedDy;
  }

  if (mode === "icon") {
    // Keep 1:1 pixel square (nw * natW === nh * natH -> nh = nw * aspect)
    const targetH = Math.min(1 - ny, nw * aspect);
    const targetW = targetH / aspect;
    if (action.includes("w")) {
      nx = startCrop.x + (startCrop.w - targetW);
    }
    if (action.includes("n")) {
      ny = startCrop.y + (startCrop.h - targetH);
    }
    nw = Math.max(minFrac, targetW);
    nh = Math.max(minFrac, targetH);
  }

  return {
    x: Math.max(0, nx),
    y: Math.max(0, ny),
    w: Math.min(1 - Math.max(0, nx), nw),
    h: Math.min(1 - Math.max(0, ny), nh),
  };
}

export function ImageCropModal({ imageSrc, mode, onClose, onApply }: ImageCropModalProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [crop, setCrop] = useState<CropRect>({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const [cropError, setCropError] = useState<string | null>(null);

  useEffect(() => {
    if (!imageSrc) return;
    setCropError(null);
    const imgEl = imgRef.current;
    if (imgEl?.complete && imgEl.naturalWidth > 0) {
      setNaturalSize({ w: imgEl.naturalWidth, h: imgEl.naturalHeight });
    } else {
      setNaturalSize(null);
    }
  }, [imageSrc]);

  useEffect(() => () => dragCleanupRef.current?.(), []);

  const initCropForImage = (natW: number, natH: number) => {
    setNaturalSize({ w: natW, h: natH });
    if (mode === "icon") {
      // Default centered 1:1 square
      const sidePx = Math.min(natW, natH) * 0.85;
      const w = sidePx / natW;
      const h = sidePx / natH;
      setCrop({
        x: (1 - w) / 2,
        y: (1 - h) / 2,
        w,
        h,
      });
    } else {
      setCrop({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
    }
  };

  const startDrag = (e: React.PointerEvent, action: CropAction) => {
    if (e.button !== 0 || !stageRef.current || !naturalSize) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = stageRef.current.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startCrop = { ...crop };
    const aspect = naturalSize.w / naturalSize.h;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / rect.width;
      const dy = (ev.clientY - startY) / rect.height;
      setCrop(computeUpdatedCrop(startCrop, action, dx, dy, mode, aspect));
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", cleanup);
      window.removeEventListener("pointercancel", cleanup);
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", cleanup, { once: true });
    window.addEventListener("pointercancel", cleanup, { once: true });
  };

  const handleCornerKeyDown = (e: React.KeyboardEvent, corner: CropCorner) => {
    if (!naturalSize) return;
    const step = e.shiftKey ? 0.05 : 0.015;
    let dx = 0;
    let dy = 0;
    if (e.key === "ArrowLeft") dx = -step;
    else if (e.key === "ArrowRight") dx = step;
    else if (e.key === "ArrowUp") dy = -step;
    else if (e.key === "ArrowDown") dy = step;
    else return;

    e.preventDefault();
    e.stopPropagation();
    const aspect = naturalSize.w / naturalSize.h;
    setCrop((prev) => computeUpdatedCrop(prev, corner, dx, dy, mode, aspect));
  };

  const handleApply = () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;

    const sx = Math.round(crop.x * naturalSize.w);
    const sy = Math.round(crop.y * naturalSize.h);
    const sw = Math.max(1, Math.round(crop.w * naturalSize.w));
    const sh = Math.max(1, Math.round(crop.h * naturalSize.h));

    const maxDim = mode === "icon" ? 256 : 900;
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const outW = Math.max(1, Math.round(sw * scale));
    const outH = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    try {
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
      let dataUrl =
        mode === "reference" ? canvas.toDataURL("image/webp", 0.88) : canvas.toDataURL("image/png");
      if (!dataUrl.startsWith("data:image/")) {
        dataUrl = canvas.toDataURL("image/png");
      }
      onApply(dataUrl);
      onClose();
    } catch {
      setCropError("External image blocks browser cropping (CORS). Upload a local image to crop.");
    }
  };

  return (
    <ModalDialog
      isOpen={Boolean(imageSrc)}
      onClose={onClose}
      titleId="image-crop-title"
      maxWidthClass="max-w-md"
      backdropZIndexClass="z-[70]"
    >
      {imageSrc && (
        <>
          <div className="flex items-center justify-between border-b border-hairline px-5 py-3.5">
            <h2 id="image-crop-title" className="text-sm font-semibold text-ink">
              {mode === "icon" ? "Crop node icon" : "Crop image"}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close crop dialog"
              className="btn-press rounded-lg p-1 text-muted hover:bg-hover hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col items-center justify-center bg-subtle p-5">
            <div
              ref={stageRef}
              className="relative inline-block max-h-[340px] max-w-full overflow-hidden rounded-lg select-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop source"
                crossOrigin="anonymous"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  initCropForImage(el.naturalWidth, el.naturalHeight);
                }}
                onError={() => {
                  setNaturalSize(null);
                  setCropError("Could not load this image for cropping.");
                }}
                className="block max-h-[340px] max-w-full object-contain"
              />

              {naturalSize && (
                <div
                  onPointerDown={(e) => startDrag(e, "move")}
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.w * 100}%`,
                    height: `${crop.h * 100}%`,
                    boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.52)",
                  }}
                  className={`absolute cursor-move border-2 border-white ${
                    mode === "icon" ? "rounded-full" : "rounded-sm"
                  }`}
                >
                  {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                    <button
                      key={corner}
                      type="button"
                      aria-label={CORNER_LABELS[corner]}
                      onPointerDown={(e) => startDrag(e, corner)}
                      onKeyDown={(e) => handleCornerKeyDown(e, corner)}
                      className={`absolute h-3.5 w-3.5 rounded-full border border-ink bg-white shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ink ${
                        corner === "nw"
                          ? "-left-1.5 -top-1.5 cursor-nwse-resize"
                          : corner === "ne"
                            ? "-right-1.5 -top-1.5 cursor-nesw-resize"
                            : corner === "sw"
                              ? "-bottom-1.5 -left-1.5 cursor-nesw-resize"
                              : "-bottom-1.5 -right-1.5 cursor-nwse-resize"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {cropError && (
              <p className="mt-3 text-center text-xs text-red-600 dark:text-red-400">{cropError}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-hairline px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="btn-press rounded-xl px-3.5 py-1.5 text-xs font-medium text-muted hover:bg-hover hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!naturalSize}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-contrast px-4 py-1.5 text-xs font-medium text-on-contrast hover:bg-contrast-hover disabled:opacity-45"
            >
              <Check className="h-3.5 w-3.5" />
              Apply crop
            </button>
          </div>
        </>
      )}
    </ModalDialog>
  );
}
