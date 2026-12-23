"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { isSafeMediaUrl } from "@/lib/security";
import { isVideoUrl } from "@/features/uploads/types";

export interface ImageLightboxModalProps {
  src: string | null;
  alt?: string;
  onClose: () => void;
}

/**
 * Fullscreen image preview overlay with zoom controls (50%-300%),
 * drag-to-pan when zoomed in, background scroll lock, and Escape support.
 */
export function ImageLightboxModal({
  src,
  alt = "Ảnh phóng to",
  onClose,
}: ImageLightboxModalProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const isVisible = Boolean(src && isSafeMediaUrl(src));
  const isVideo = Boolean(src && isVideoUrl(src));

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
    dragStartRef.current = null;
  }, [src]);

  useEffect(() => {
    if (!isVisible) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isVisible, onClose]);

  if (!isVisible || !src) return null;

  if (isVideo) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={alt}
        className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-4 overscroll-contain"
        onClick={onClose}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng xem video"
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-slate-900/80 border border-white/15 text-white hover:bg-white/20 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        <div
          className="max-w-3xl w-full max-h-[85vh] rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/15 flex items-center justify-center"
          onClick={(e) => e.stopPropagation()}
        >
          <video
            src={src}
            controls
            autoPlay
            playsInline
            className="w-full max-h-[80vh] object-contain"
          />
        </div>
      </div>
    );
  }

  const updateZoom = (nextZoom: number) => {
    const clamped = Math.min(3, Math.max(0.5, Number(nextZoom.toFixed(2))));
    setZoom(clamped);
    if (clamped <= 1) {
      setPan({ x: 0, y: 0 });
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    if (zoom <= 1) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!isDragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
    dragStartRef.current = null;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-slate-950/85 p-4 overscroll-contain select-none"
      onClick={onClose}
      onWheel={(e) => {
        e.stopPropagation();
        updateZoom(zoom + (e.deltaY < 0 ? 0.25 : -0.25));
      }}
    >
      <div
        className="absolute top-4 right-4 z-10 flex items-center gap-1.5 rounded-full bg-slate-900/80 border border-white/15 px-2.5 py-1.5 text-white backdrop-blur-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => updateZoom(zoom - 0.25)}
          aria-label="Thu nhỏ ảnh"
          className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          title="Đặt lại kích thước gốc"
          className="min-w-[46px] text-center text-xs font-semibold tabular-nums hover:bg-white/15 rounded-full px-2 py-1 transition-colors cursor-pointer"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => updateZoom(zoom + 0.25)}
          aria-label="Phóng to ảnh"
          className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          aria-label="Đặt lại thu phóng"
          className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-white/20 mx-0.5" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng xem ảnh"
          className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="w-full h-full overflow-hidden flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
          className={`max-h-[85vh] max-w-[85vw] object-contain rounded-xl shadow-2xl bg-white origin-center touch-none ${
            isDragging
              ? "cursor-grabbing transition-none"
              : zoom > 1
              ? "cursor-grab transition-transform duration-150"
              : "transition-transform duration-150"
          }`}
        />
      </div>
    </div>
  );
}
