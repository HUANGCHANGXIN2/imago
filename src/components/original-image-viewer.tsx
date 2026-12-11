/**
 * [INPUT]: 依赖 react、react-dom、motion/react、lucide-react、src/components/ui/tooltip.tsx、src/components/providers.tsx 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 OriginalImageViewer 小红书风格全屏原图预览层（适度高斯模糊背景、zoom-out 指针、带悬浮提示的底部药丸工具栏：切图/缩放百分比/1:1原始尺寸与适应页面切换/旋转/下载）
 * [POS]: src/components 的独立原图检视器，由 WorkMediaStage 点击图片时通过 Portal 触发
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Minimize2,
  RotateCwSquare,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAppContext } from '@/components/providers';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { WorkMediaItem } from '@/types/portfolio';

interface OriginalImageViewerProps {
  open: boolean;
  workSlug: string;
  workTitle: string;
  slides: WorkMediaItem[];
  initialIndex: number;
  fallbackWidth?: number;
  fallbackHeight?: number;
  onClose: (finalIndex: number) => void;
}

const MIN_SCALE = 0.2;
const MAX_SCALE = 3;
const ZOOM_STEP = 0.25;

function computeFitScale(
  naturalW: number,
  naturalH: number,
  rotation: number,
  viewportW: number,
  viewportH: number
): number {
  const isRotatedQuarter = Math.abs(rotation) % 180 === 90;
  const effW = isRotatedQuarter ? naturalH : naturalW;
  const effH = isRotatedQuarter ? naturalW : naturalH;
  const availW = Math.max(240, viewportW - 48);
  const availH = Math.max(240, viewportH - 116);
  const ratio = Math.min(availW / effW, availH / effH, 1);
  return Math.max(MIN_SCALE, ratio);
}

function getDownloadFilename(slug: string, slideIndex: number, url: string): string {
  const cleanUrl = url.split('?')[0] ?? '';
  const match = cleanUrl.match(/\.([a-zA-Z0-9]{2,5})$/);
  const ext = match ? match[1].toLowerCase() : 'webp';
  const pad = String(slideIndex + 1).padStart(2, '0');
  return `${slug}-${pad}.${ext}`;
}

export function OriginalImageViewer({
  open,
  workSlug,
  workTitle,
  slides,
  initialIndex,
  fallbackWidth = 900,
  fallbackHeight = 1200,
  onClose,
}: OriginalImageViewerProps) {
  const { locale } = useAppContext();
  const [viewerIndex, setViewerIndex] = useState(initialIndex);
  const totalSlides = slides.length;
  const slide = slides[viewerIndex] ?? slides[0];

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: slide?.width || fallbackWidth,
    h: slide?.height || fallbackHeight,
  });
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });
  const [rotation, setRotation] = useState(0);
  const [mode, setMode] = useState<'fit' | 'actual' | 'custom'>('fit');
  const [customScale, setCustomScale] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [downloading, setDownloading] = useState(false);

  const panStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Track viewport resize
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    onResize();
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [open]);

  // Sync starting slide index only when viewer opens
  useEffect(() => {
    if (open) {
      setViewerIndex(initialIndex);
    }
  }, [open, initialIndex]);

  // Reset transform state when opening or changing slide inside viewer
  useEffect(() => {
    if (!open) return;
    setNaturalSize({
      w: slide?.width || fallbackWidth,
      h: slide?.height || fallbackHeight,
    });
    setRotation(0);
    setMode('fit');
    setPan({ x: 0, y: 0 });
  }, [open, slide?.url, slide?.width, slide?.height, fallbackWidth, fallbackHeight]);

  const handleViewerPrev = useCallback(() => {
    if (totalSlides <= 1) return;
    setViewerIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  const handleViewerNext = useCallback(() => {
    if (totalSlides <= 1) return;
    setViewerIndex((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const handleCloseViewer = useCallback(() => {
    onClose(viewerIndex);
  }, [onClose, viewerIndex]);

  const fitScale = computeFitScale(
    naturalSize.w,
    naturalSize.h,
    rotation,
    viewport.w,
    viewport.h
  );

  const activeScale =
    mode === 'fit' ? fitScale : mode === 'actual' ? 1 : customScale;
  const displayPercent = Math.round(activeScale * 100);
  const isAtActualSize = Math.abs(activeScale - 1) < 0.02;
  const canPan = activeScale > fitScale + 0.02;

  const handleZoomIn = useCallback(() => {
    const next = Math.min(MAX_SCALE, +(activeScale + ZOOM_STEP).toFixed(2));
    setCustomScale(next);
    setMode(Math.abs(next - 1) < 0.02 ? 'actual' : 'custom');
  }, [activeScale]);

  const handleZoomOut = useCallback(() => {
    const next = Math.max(MIN_SCALE, +(activeScale - ZOOM_STEP).toFixed(2));
    setCustomScale(next);
    setMode(Math.abs(next - fitScale) < 0.02 ? 'fit' : 'custom');
    if (next <= fitScale + 0.02) {
      setPan({ x: 0, y: 0 });
    }
  }, [activeScale, fitScale]);

  const handleToggleActualOrFit = useCallback(() => {
    setPan({ x: 0, y: 0 });
    if (isAtActualSize) {
      setMode('fit');
    } else {
      setMode('actual');
      setCustomScale(1);
    }
  }, [isAtActualSize]);

  const handleRotate = useCallback(() => {
    setRotation((prev) => prev + 90);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleDownload = useCallback(async () => {
    if (!slide?.url || downloading) return;
    setDownloading(true);
    const filename = getDownloadFilename(workSlug, viewerIndex, slide.url);
    try {
      const response = await fetch(slide.url);
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      const a = document.createElement('a');
      a.href = slide.url;
      a.download = filename;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloading(false);
    }
  }, [slide?.url, downloading, workSlug, viewerIndex]);

  // Capture Escape & Arrow keys so viewer navigation never leaks to the underlying modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleCloseViewer();
        return;
      }
      if (totalSlides > 1 && e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        handleViewerPrev();
        return;
      }
      if (totalSlides > 1 && e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        handleViewerNext();
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        setMode('fit');
        setPan({ x: 0, y: 0 });
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRotate();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    open,
    totalSlides,
    handleCloseViewer,
    handleViewerPrev,
    handleViewerNext,
    handleZoomIn,
    handleZoomOut,
    handleRotate,
  ]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && slide?.url && (
        <motion.div
          key="original-image-viewer"
          data-original-viewer="true"
          role="dialog"
          aria-modal="true"
          aria-label={locale.openOriginal}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          onClick={() => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              return;
            }
            handleCloseViewer();
          }}
          className="pointer-events-auto fixed inset-0 z-[80] flex cursor-zoom-out items-center justify-center overflow-hidden bg-black/38 backdrop-blur-md dark:bg-black/52"
        >
          {/* Image Canvas (centered, natural px * scale, smooth zoom & rotate) */}
          <div
            onPointerDown={(e) => {
              if (!canPan) return;
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              panStartRef.current = {
                pointerX: e.clientX,
                pointerY: e.clientY,
                startX: pan.x,
                startY: pan.y,
                moved: false,
              };
            }}
            onPointerMove={(e) => {
              const state = panStartRef.current;
              if (!state) return;
              const dx = e.clientX - state.pointerX;
              const dy = e.clientY - state.pointerY;
              if (!state.moved && Math.hypot(dx, dy) > 4) {
                state.moved = true;
              }
              if (state.moved) {
                setPan({ x: state.startX + dx, y: state.startY + dy });
              }
            }}
            onPointerUp={(e) => {
              const state = panStartRef.current;
              if (!state) return;
              if (state.moved) {
                suppressClickRef.current = true;
                window.setTimeout(() => {
                  suppressClickRef.current = false;
                }, 80);
              }
              panStartRef.current = null;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            onPointerCancel={() => {
              panStartRef.current = null;
            }}
            className="flex h-full w-full items-center justify-center pb-14"
          >
            <motion.img
              key={`zoom-${workSlug}-${viewerIndex}`}
              src={slide.url}
              alt={slide.alt || workTitle}
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                }
              }}
              initial={{ scale: activeScale * 0.94, opacity: 0 }}
              animate={{
                x: pan.x,
                y: pan.y,
                scale: activeScale,
                rotate: rotation,
                opacity: 1,
              }}
              exit={{ scale: activeScale * 0.94, opacity: 0 }}
              transition={{
                x: { duration: 0 },
                y: { duration: 0 },
                scale: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
                rotate: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                opacity: { duration: 0.16, ease: 'easeOut' },
              }}
              style={{
                width: naturalSize.w,
                height: naturalSize.h,
              }}
              className="max-h-none max-w-none cursor-zoom-out select-none object-contain shadow-2xl"
            />
          </div>

          {/* Xiaohongshu-style Bottom Floating Control Pill with hover tooltips */}
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="fixed bottom-5 left-1/2 z-20 flex h-10 -translate-x-1/2 cursor-default items-center gap-0.5 rounded-full border border-white/12 bg-zinc-900/82 px-3 text-white/90 shadow-xl backdrop-blur-md"
          >
            {/* Slide Prev / Counter / Next */}
            {totalSlides > 1 && (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={locale.prevSlide}
                      onClick={handleViewerPrev}
                      className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/12 hover:text-white"
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={10} className="z-[90]">
                    {locale.prevSlide}
                  </TooltipContent>
                </Tooltip>
                <span className="min-w-[2.4rem] text-center font-mono text-xs tabular-nums text-white/90 select-none">
                  {viewerIndex + 1}/{totalSlides}
                </span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={locale.nextSlide}
                      onClick={handleViewerNext}
                      className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/12 hover:text-white"
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={10} className="z-[90]">
                    {locale.nextSlide}
                  </TooltipContent>
                </Tooltip>
                <span
                  aria-hidden="true"
                  className="mx-1.5 h-3.5 w-px bg-white/18"
                />
              </>
            )}

            {/* Zoom Out / Percentage / Zoom In / 1:1 Actual-vs-Fit Toggle */}
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <button
                    type="button"
                    aria-label={locale.zoomOut}
                    disabled={activeScale <= MIN_SCALE + 0.01}
                    onClick={handleZoomOut}
                    className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/12 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ZoomOut className="size-4" aria-hidden="true" />
                  </button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={10} className="z-[90]">
                {locale.zoomOut}
              </TooltipContent>
            </Tooltip>

            <span className="min-w-[3rem] text-center font-mono text-xs tabular-nums text-white/90 select-none">
              {displayPercent}%
            </span>

            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <button
                    type="button"
                    aria-label={locale.zoomIn}
                    disabled={activeScale >= MAX_SCALE - 0.01}
                    onClick={handleZoomIn}
                    className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/12 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ZoomIn className="size-4" aria-hidden="true" />
                  </button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={10} className="z-[90]">
                {locale.zoomIn}
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={isAtActualSize ? locale.fitToPage : locale.actualSize}
                  onClick={handleToggleActualOrFit}
                  className="ml-0.5 inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/12 hover:text-white"
                >
                  {isAtActualSize ? (
                    <Minimize2 className="size-4" aria-hidden="true" />
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="size-4"
                      aria-hidden="true"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="3" />
                      <path d="M8 9.5V15" />
                      <path d="M12 10.5h.01" />
                      <path d="M12 14h.01" />
                      <path d="M16 9.5V15" />
                    </svg>
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={10} className="z-[90]">
                {isAtActualSize ? locale.fitToPage : locale.actualSize}
              </TooltipContent>
            </Tooltip>

            <span
              aria-hidden="true"
              className="mx-1.5 h-3.5 w-px bg-white/18"
            />

            {/* Rotate + Download */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={locale.rotateImage}
                  onClick={handleRotate}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/12 hover:text-white"
                >
                  <RotateCwSquare className="size-4" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={10} className="z-[90]">
                {locale.rotateImage}
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <button
                    type="button"
                    aria-label={locale.downloadImage}
                    disabled={downloading}
                    onClick={handleDownload}
                    className="ml-0.5 inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/12 hover:text-white disabled:opacity-45"
                  >
                    <Download className="size-4" aria-hidden="true" />
                  </button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={10} className="z-[90]">
                {locale.downloadImage}
              </TooltipContent>
            </Tooltip>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
