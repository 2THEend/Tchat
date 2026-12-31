import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Loader2 } from 'lucide-react';

interface AvatarCropModalProps {
  file: File;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

const CROP_VIEWPORT_SIZE = 280;
const OUTPUT_SIZE = 512;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

interface Offset {
  x: number;
  y: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  file,
  onCancel,
  onConfirm,
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const activePointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);

  // Create and clean up object URL for source image
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Scale where the shorter edge exactly fills CROP_VIEWPORT_SIZE
  const baseScale = naturalSize
    ? Math.max(CROP_VIEWPORT_SIZE / naturalSize.w, CROP_VIEWPORT_SIZE / naturalSize.h)
    : 1;

  const getClampedOffset = useCallback(
    (nextX: number, nextY: number, nextZoom: number): Offset => {
      if (!naturalSize) return { x: 0, y: 0 };
      const renderedW = naturalSize.w * baseScale * nextZoom;
      const renderedH = naturalSize.h * baseScale * nextZoom;
      const maxX = Math.max(0, (renderedW - CROP_VIEWPORT_SIZE) / 2);
      const maxY = Math.max(0, (renderedH - CROP_VIEWPORT_SIZE) / 2);
      return {
        x: clamp(nextX, -maxX, maxX),
        y: clamp(nextY, -maxY, maxY),
      };
    },
    [naturalSize, baseScale]
  );

  // Keep offset inside bounds whenever zoom changes
  const handleZoomChange = useCallback(
    (nextZoomRaw: number) => {
      const nextZoom = clamp(nextZoomRaw, MIN_ZOOM, MAX_ZOOM);
      setZoom(nextZoom);
      setOffset((prev) => getClampedOffset(prev.x, prev.y, nextZoom));
    },
    [getClampedOffset]
  );

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.current.size === 1) {
      setIsDragging(true);
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      };
      pinchStartRef.current = null;
    } else if (activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { distance: Math.max(dist, 1), zoom };
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointers.current.has(e.pointerId) || !naturalSize) return;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const scaleFactor = dist / pinchStartRef.current.distance;
      handleZoomChange(pinchStartRef.current.zoom * scaleFactor);
      return;
    }

    if (activePointers.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setOffset(
        getClampedOffset(dragStartRef.current.offsetX + dx, dragStartRef.current.offsetY + dy, zoom)
      );
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size === 0) {
      setIsDragging(false);
      dragStartRef.current = null;
      pinchStartRef.current = null;
    } else if (activePointers.current.size === 1) {
      const remaining = Array.from(activePointers.current.values())[0];
      pinchStartRef.current = null;
      dragStartRef.current = {
        x: remaining.x,
        y: remaining.y,
        offsetX: offset.x,
        offsetY: offset.y,
      };
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = -e.deltaY * 0.002;
    handleZoomChange(zoom + delta);
  };

  const handleConfirm = () => {
    const img = imgRef.current;
    if (!img || !naturalSize || isExporting) return;

    setIsExporting(true);
    setExportError(null);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setExportError('Could not prepare image crop.');
        setIsExporting(false);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Map crop viewport coordinates back onto the natural image
      const effectiveScale = baseScale * zoom;
      const sourceWidth = CROP_VIEWPORT_SIZE / effectiveScale;
      const sourceHeight = CROP_VIEWPORT_SIZE / effectiveScale;

      const sourceCenterX = naturalSize.w / 2 - offset.x / effectiveScale;
      const sourceCenterY = naturalSize.h / 2 - offset.y / effectiveScale;

      const sx = clamp(sourceCenterX - sourceWidth / 2, 0, Math.max(0, naturalSize.w - sourceWidth));
      const sy = clamp(sourceCenterY - sourceHeight / 2, 0, Math.max(0, naturalSize.h - sourceHeight));

      // Preserve PNG / WebP / JPEG MIME types cleanly
      const sourceMime = file.type.toLowerCase();
      const targetMime =
        sourceMime === 'image/png'
          ? 'image/png'
          : sourceMime === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg';

      if (targetMime === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      }

      ctx.drawImage(img, sx, sy, sourceWidth, sourceHeight, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const ext =
        targetMime === 'image/png' ? 'png' : targetMime === 'image/webp' ? 'webp' : 'jpg';
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'avatar';

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            setExportError('Could not create cropped image.');
            setIsExporting(false);
            return;
          }
          const croppedFile = new File([blob], `${baseName}-cropped.${ext}`, {
            type: targetMime,
            lastModified: Date.now(),
          });
          setIsExporting(false);
          onConfirm(croppedFile);
        },
        targetMime,
        targetMime === 'image/png' ? undefined : 0.92
      );
    } catch {
      setExportError('Failed to crop image. Please try another photo.');
      setIsExporting(false);
    }
  };

  const renderedW = naturalSize ? naturalSize.w * baseScale * zoom : CROP_VIEWPORT_SIZE;
  const renderedH = naturalSize ? naturalSize.h * baseScale * zoom : CROP_VIEWPORT_SIZE;
  const isAdjusted = zoom !== 1 || offset.x !== 0 || offset.y !== 0;

  return (
    <div
      id="avatar-crop-modal"
      className="fixed inset-0 z-50 bg-[#F2F2F5] text-neutral-900 flex flex-col overflow-hidden"
    >
      {/* Header */}
      <header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3 flex items-center justify-between shrink-0">
        <button
          id="btn-crop-cancel"
          type="button"
          onClick={onCancel}
          disabled={isExporting}
          className="h-9 px-2 text-[15.5px] font-medium text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer disabled:opacity-50"
        >
          Cancel
        </button>

        <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-neutral-900">
          Crop Photo
        </h2>

        <button
          id="btn-crop-confirm"
          type="button"
          onClick={handleConfirm}
          disabled={!naturalSize || isExporting}
          className="h-9 px-4 rounded-full bg-[#007AFF] hover:bg-[#006DE6] text-white text-[14px] font-semibold transition-colors disabled:bg-black/[0.07] disabled:text-neutral-400 cursor-pointer active:scale-95"
        >
          {isExporting ? 'Applying...' : 'Use Photo'}
        </button>
      </header>

      {/* Crop Stage */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 gap-5 min-h-0">
        <p className="text-[13.5px] text-neutral-500 text-center">
          Drag to reposition. Pinch or slide to zoom.
        </p>

        <div
          className="relative rounded-[28px] overflow-hidden bg-neutral-200 shadow-[0_14px_40px_rgba(0,0,0,0.14)] ring-[1px] ring-black/10 select-none touch-none cursor-grab active:cursor-grabbing"
          style={{ width: CROP_VIEWPORT_SIZE, height: CROP_VIEWPORT_SIZE }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onWheel={handleWheel}
        >
          {!naturalSize && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="w-6 h-6 text-neutral-500 animate-spin" />
            </div>
          )}

          {imageUrl && (
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                setNaturalSize({
                  w: target.naturalWidth || 1,
                  h: target.naturalHeight || 1,
                });
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className={`absolute left-1/2 top-1/2 max-w-none pointer-events-none select-none ${
                naturalSize ? 'opacity-100' : 'opacity-0'
              }`}
              style={{
                width: `${renderedW}px`,
                height: `${renderedH}px`,
                transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
              }}
            />
          )}

          {/* Subtle rule-of-thirds grid while dragging */}
          <div
            className={`absolute inset-0 pointer-events-none transition-opacity duration-150 ${
              isDragging ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          >
            <div className="absolute inset-y-0 left-1/3 w-px bg-white/55" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-white/55" />
            <div className="absolute inset-x-0 top-1/3 h-px bg-white/55" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-white/55" />
          </div>

          {/* Crisp inner frame highlight */}
          <div
            className="absolute inset-0 rounded-[28px] ring-1 ring-inset ring-white/40 pointer-events-none"
            aria-hidden="true"
          />
        </div>

        {exportError && (
          <p className="text-[13px] text-[#FF3B30] text-center">{exportError}</p>
        )}
      </div>

      {/* Bottom Zoom Controls */}
      <div className="px-6 pt-3 pb-[max(2rem,env(safe-area-inset-bottom,0px))] shrink-0 space-y-3 max-w-sm w-full mx-auto">
        <div className="px-4 py-3 rounded-[20px] ios-tile flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.2)}
            aria-label="Zoom out"
            className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
          >
            <ZoomOut className="w-[18px] h-[18px]" />
          </button>

          <input
            id="input-crop-zoom"
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
            aria-label="Zoom level"
            className="flex-1 h-1.5 rounded-full bg-black/[0.12] accent-[#007AFF] cursor-pointer"
          />

          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.2)}
            aria-label="Zoom in"
            className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
          >
            <ZoomIn className="w-[18px] h-[18px]" />
          </button>
        </div>

        <div className="flex justify-center h-8">
          {isAdjusted && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full text-[13px] font-medium text-neutral-600 hover:text-neutral-900 hover:bg-black/[0.05] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
