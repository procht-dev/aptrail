"use client";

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

export function ImageCropModal({ imageSrc, mode, onClose, onApply }: ImageCropModalProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [crop, setCrop] = useState<CropRect>({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const [cropError, setCropError] = useState<string | null>(null);

  useEffect(() => {
    setNaturalSize(null);
    setCropError(null);
  }, [imageSrc]);

  if (!imageSrc) return null;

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

  const startDrag = (
    e: React.PointerEvent,
    action: "move" | "nw" | "ne" | "sw" | "se",
  ) => {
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

      if (action === "move") {
        const nx = Math.max(0, Math.min(1 - startCrop.w, startCrop.x + dx));
        const ny = Math.max(0, Math.min(1 - startCrop.h, startCrop.y + dy));
        setCrop({ ...startCrop, x: nx, y: ny });
        return;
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

      setCrop({
        x: Math.max(0, nx),
        y: Math.max(0, ny),
        w: Math.min(1 - Math.max(0, nx), nw),
        h: Math.min(1 - Math.max(0, ny), nh),
      });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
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
      const dataUrl = canvas.toDataURL("image/png");
      onApply(dataUrl);
      onClose();
    } catch {
      setCropError(
        "External image blocks browser cropping (CORS). Upload a local image to crop.",
      );
    }
  };

  return (
    <div
      onClick={onClose}
      className="animate-backdrop-fade fixed inset-0 z-[70] flex items-center justify-center bg-[#393E46]/35 p-4 backdrop-blur-[3px] dark:bg-black/65"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-enter w-full max-w-md overflow-hidden rounded-2xl border border-[#393E46]/12 bg-white shadow-[0_24px_60px_rgba(57,62,70,0.22)] dark:border-[#F7F7F7]/12 dark:bg-[#2B2F36]"
      >
        <div className="flex items-center justify-between border-b border-[#EEEEEE] px-5 py-3.5 dark:border-[#393E46]">
          <h3 className="text-[14.5px] font-semibold text-[#393E46] dark:text-[#F7F7F7]">
            {mode === "icon" ? "Crop node icon" : "Crop image"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center justify-center bg-[#F7F7F7] p-5 dark:bg-[#22252A]">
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
                  <span
                    key={corner}
                    onPointerDown={(e) => startDrag(e, corner)}
                    className={`absolute h-3 w-3 rounded-full border border-[#393E46] bg-white shadow-sm ${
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
            <p className="mt-3 text-center text-[12px] text-red-600 dark:text-red-400">
              {cropError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#EEEEEE] px-5 py-3 dark:border-[#393E46]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-3.5 py-1.5 text-[12.5px] font-medium text-[#929AAB] hover:bg-[#EEEEEE] hover:text-[#393E46] dark:hover:bg-[#393E46] dark:hover:text-[#F7F7F7]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={!naturalSize}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#393E46] px-4 py-1.5 text-[12.5px] font-medium text-[#F7F7F7] hover:bg-[#2B2F36] disabled:opacity-45 dark:bg-[#EEEEEE] dark:text-[#22252A] dark:hover:bg-white"
          >
            <Check className="h-3.5 w-3.5" />
            Apply crop
          </button>
        </div>
      </div>
    </div>
  );
}
