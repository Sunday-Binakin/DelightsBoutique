"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { resolveAssetUrl } from "@/lib/asset-url";

interface FocalPointPickerProps {
  imageUrl: string;
  focalX?: number;
  focalY?: number;
  onChange: (focalX: number, focalY: number) => void;
}

/** Lets an admin mark which part of an uploaded photo must stay visible once a banner's
 * aspect ratio crops it (object-cover) — the card's own live preview just above this
 * already reflects the result, since it reads the same focalX/focalY. */
export function FocalPointPicker({ imageUrl, focalX = 50, focalY = 50, onChange }: FocalPointPickerProps) {
  const imgRef = useRef<HTMLImageElement>(null);

  function setFromPointer(e: { clientX: number; clientY: number }) {
    const rect = imgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    onChange(Math.round(x), Math.round(y));
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLImageElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setFromPointer(e);
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLImageElement>) {
    if (e.buttons !== 1) return;
    setFromPointer(e);
  }

  const isCentered = focalX === 50 && focalY === 50;

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm font-medium text-foreground">Focal Point</p>
      <p className="text-xs text-muted-foreground">
        Click or drag on the photo to mark what should stay in frame when it gets cropped.
      </p>
      <div className="relative inline-block max-w-full select-none">
        {/* eslint-disable-next-line @next/next/no-img-element -- served from the API host, not optimised by next/image */}
        <img
          ref={imgRef}
          src={resolveAssetUrl(imageUrl)}
          alt=""
          draggable={false}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          className="max-h-80 w-auto max-w-full cursor-crosshair rounded-lg border border-input-border bg-muted"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary/80 shadow"
          style={{ left: `${focalX}%`, top: `${focalY}%` }}
        />
      </div>
      {!isCentered && (
        <button
          type="button"
          onClick={() => onChange(50, 50)}
          className="self-start text-xs text-muted-foreground hover:text-primary"
        >
          Reset to center
        </button>
      )}
    </div>
  );
}
