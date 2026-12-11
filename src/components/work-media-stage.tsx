/**
 * [INPUT]: 依赖 react、react-dom、motion/react、lucide-react、src/components/providers.tsx、src/lib/utils.ts 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 WorkMediaStage 小红书风格全铺满媒体画布组件（无闪白鼠标/触控拖拽滑动、点击图片毛玻璃高斯模糊全屏看原图、微缩 LQIP 高斯模糊渐显、悬停圆形切换钮、无底极简圆点与视频播放）
 * [POS]: src/components 的共享媒体展示舞台，被 WorkLightbox 与 WorkDetailView 共同复用以保证双端视觉同构
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { cn } from '@/lib/utils';
import type { WorkListItem, WorkMediaItem } from '@/types/portfolio';

interface WorkMediaStageProps {
  work: WorkListItem;
  imageSlides: WorkMediaItem[];
  slideIndex: number;
  direction: number;
  onPrev: () => void;
  onNext: () => void;
  onSelectSlide: (index: number) => void;
  enableWheel?: boolean;
  className?: string;
}

const decodedImageCache = new Set<string>();

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? '100%' : direction < 0 ? '-100%' : '0%',
  }),
  center: {
    x: '0%',
  },
  exit: (direction: number) => ({
    x: direction > 0 ? '-100%' : direction < 0 ? '100%' : '0%',
  }),
};

interface SlideFrameProps {
  slide: WorkMediaItem;
  fallbackTitle: string;
  fallbackWidth: number;
  fallbackHeight: number;
  isDraggable: boolean;
  onDecoded: (slide: WorkMediaItem) => void;
  onInspectOriginal: () => void;
}

function SlideFrame({
  slide,
  fallbackTitle,
  fallbackWidth,
  fallbackHeight,
  isDraggable,
  onDecoded,
  onInspectOriginal,
}: SlideFrameProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(() => decodedImageCache.has(slide.url));

  const slideWidth = slide.width || fallbackWidth || 900;
  const slideHeight = slide.height || fallbackHeight || 1200;

  useEffect(() => {
    const img = imgRef.current;
    if (decodedImageCache.has(slide.url)) {
      setLoaded(true);
      onDecoded(slide);
      return;
    }
    if (img && img.complete && img.naturalWidth > 0) {
      decodedImageCache.add(slide.url);
      setLoaded(true);
      onDecoded(slide);
    }
  }, [slide, onDecoded]);

  const handleLoad = () => {
    decodedImageCache.add(slide.url);
    setLoaded(true);
    onDecoded(slide);
  };

  return (
    <div
      onClick={onInspectOriginal}
      className={cn(
        'relative h-full w-full overflow-hidden',
        isDraggable
          ? 'cursor-grab active:cursor-grabbing'
          : 'cursor-zoom-in'
      )}
    >
      <img
        ref={imgRef}
        src={slide.url}
        alt={slide.alt || fallbackTitle}
        width={slideWidth}
        height={slideHeight}
        fetchPriority="high"
        draggable={false}
        decoding="sync"
        onLoad={handleLoad}
        onError={() => setLoaded(true)}
        className={cn(
          'absolute inset-0 block h-full w-full select-none object-cover object-center transition-[opacity,filter] duration-300 ease-out motion-reduce:transition-none',
          loaded ? 'opacity-100 blur-0' : 'opacity-0 blur-sm'
        )}
      />
    </div>
  );
}

export function WorkMediaStage({
  work,
  imageSlides,
  slideIndex,
  direction,
  onPrev,
  onNext,
  onSelectSlide,
  enableWheel = false,
  className,
}: WorkMediaStageProps) {
  const { locale } = useAppContext();
  const wheelLockRef = useRef<number>(0);
  const didDragRef = useRef<boolean>(false);
  const dragResetTimerRef = useRef<number | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [lastLoadedSlide, setLastLoadedSlide] = useState<WorkMediaItem | null>(
    null
  );
  const [initialLoaded, setInitialLoaded] = useState(() => {
    const firstUrl = imageSlides[slideIndex]?.url;
    return firstUrl ? decodedImageCache.has(firstUrl) : false;
  });

  const totalSlides = work.isVideo ? 1 : imageSlides.length;
  const activeSlide = !work.isVideo
    ? imageSlides[slideIndex] ?? imageSlides[0]
    : undefined;

  // Reset retained backdrop & zoom overlay when switching to a different work
  useEffect(() => {
    setZoomOpen(false);
    setLastLoadedSlide(null);
    const firstUrl = imageSlides[0]?.url;
    setInitialLoaded(firstUrl ? decodedImageCache.has(firstUrl) : false);
  }, [work.slug, imageSlides]);

  // Capture Escape when fullscreen original viewer is open so parent modal stays open
  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setZoomOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [zoomOpen]);

  // Preload adjacent slides into browser cache + decoded cache for zero-flash switching
  useEffect(() => {
    if (work.isVideo || imageSlides.length <= 1) return;
    const neighborIndices = [
      (slideIndex + 1) % imageSlides.length,
      (slideIndex - 1 + imageSlides.length) % imageSlides.length,
    ];
    for (const idx of neighborIndices) {
      const url = imageSlides[idx]?.url;
      if (!url || decodedImageCache.has(url)) continue;
      const img = new Image();
      img.onload = () => {
        decodedImageCache.add(url);
      };
      img.src = url;
      if (img.complete && img.naturalWidth > 0) {
        decodedImageCache.add(url);
      }
    }
  }, [work.isVideo, imageSlides, slideIndex]);

  const handleSlideDecoded = useCallback((slide: WorkMediaItem) => {
    setLastLoadedSlide(slide);
    setInitialLoaded(true);
  }, []);

  const handleInspectOriginal = useCallback(() => {
    if (didDragRef.current) return;
    if (!work.isVideo && activeSlide?.url) {
      setZoomOpen(true);
    }
  }, [work.isVideo, activeSlide?.url]);

  useEffect(() => {
    return () => {
      if (dragResetTimerRef.current !== null) {
        window.clearTimeout(dragResetTimerRef.current);
      }
    };
  }, []);

  const canSlide = !work.isVideo && totalSlides > 1;

  const stageWidth = activeSlide?.width || work.coverWidth || 900;
  const stageHeight = activeSlide?.height || work.coverHeight || 1200;
  const stageAspect =
    stageWidth > 0 && stageHeight > 0
      ? Math.max(0.45, Math.min(2, stageWidth / stageHeight))
      : 0.75;

  return (
    <>
      <div
        style={{ '--stage-aspect': String(stageAspect) } as CSSProperties}
        className={cn(
          'group/stage relative h-full w-full min-h-0 min-w-0 overflow-hidden bg-muted/60 text-foreground select-none touch-pan-y dark:bg-zinc-950 dark:text-zinc-50',
          className
        )}
        onWheel={
          enableWheel
            ? (e) => {
                if (!canSlide) return;
                if (Math.abs(e.deltaX) < 32) return;
                const now = Date.now();
                if (now - wheelLockRef.current < 320) return;
                wheelLockRef.current = now;
                if (e.deltaX > 0) onNext();
                else onPrev();
              }
            : undefined
        }
      >
        {/* Top-right floating slide counter (borderless, no background, reveals on hover / touch) */}
        {!work.isVideo && totalSlides > 1 && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute right-3 top-2.5 z-20 font-mono text-[10px] font-medium leading-none tabular-nums tracking-wider text-white/95 opacity-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] transition-opacity duration-200 group-hover/stage:opacity-100 [@media(hover:none)]:opacity-100"
          >
            {padTwo(slideIndex + 1)} / {padTwo(totalSlides)}
          </div>
        )}

        {/* Full-bleed edge-to-edge Media Surface */}
        <div className="absolute inset-0 overflow-hidden">
          {work.isVideo && work.videoUrl ? (
            <video
              key={work.videoUrl}
              src={work.videoUrl}
              poster={work.coverUrl || undefined}
              width={work.coverWidth}
              height={work.coverHeight}
              controls
              playsInline
              autoPlay
              loop
              className="absolute inset-0 block h-full w-full object-cover object-center"
            />
          ) : (
            <>
              {/* Ambient Gaussian-blur LQIP underlayer before first slide paints */}
              {work.coverBlurDataUrl && !initialLoaded && (
                <img
                  src={work.coverBlurDataUrl}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 z-0 block h-full w-full scale-110 object-cover object-center blur-2xl"
                />
              )}

              {/* Retained last-loaded slide stays underneath so slow-network jumps never flash empty background */}
              {lastLoadedSlide &&
                activeSlide &&
                lastLoadedSlide.url !== activeSlide.url && (
                  <img
                    src={lastLoadedSlide.url}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 z-0 block h-full w-full select-none object-cover object-center"
                  />
                )}

              {/* Simultaneous edge-to-edge horizontal push + mouse/touch drag-to-slide */}
              <AnimatePresence initial={false} custom={direction}>
                {activeSlide?.url && (
                  <motion.div
                    key={`${work.slug}-${slideIndex}`}
                    custom={direction}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    drag={canSlide ? 'x' : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.45}
                    dragDirectionLock
                    onDragStart={() => {
                      didDragRef.current = true;
                      if (dragResetTimerRef.current !== null) {
                        window.clearTimeout(dragResetTimerRef.current);
                        dragResetTimerRef.current = null;
                      }
                    }}
                    onDragEnd={(_, info) => {
                      const swipedNext =
                        info.offset.x < -50 || info.velocity.x < -380;
                      const swipedPrev =
                        info.offset.x > 50 || info.velocity.x > 380;
                      if (swipedNext) {
                        onNext();
                      } else if (swipedPrev) {
                        onPrev();
                      }
                      dragResetTimerRef.current = window.setTimeout(() => {
                        didDragRef.current = false;
                        dragResetTimerRef.current = null;
                      }, 120);
                    }}
                    transition={{
                      duration: 0.28,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="absolute inset-0 z-10 h-full w-full"
                  >
                    <SlideFrame
                      slide={activeSlide}
                      fallbackTitle={work.displayTitle}
                      fallbackWidth={work.coverWidth}
                      fallbackHeight={work.coverHeight}
                      isDraggable={canSlide}
                      onDecoded={handleSlideDecoded}
                      onInspectOriginal={handleInspectOriginal}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}

          {/* Compact circular prev/next arrows: hidden by default, reveal on image hover */}
          {!work.isVideo && totalSlides > 1 && (
            <>
              <button
                type="button"
                aria-label={locale.prevSlide}
                onClick={(e) => {
                  e.stopPropagation();
                  onPrev();
                }}
                className="pointer-events-none absolute left-2.5 top-1/2 z-20 inline-flex size-7 -translate-y-1/2 scale-90 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/30 text-white opacity-0 shadow-sm backdrop-blur-md transition-all duration-200 ease-out hover:scale-105 hover:bg-black/55 active:scale-95 focus-visible:pointer-events-auto focus-visible:scale-100 focus-visible:opacity-100 group-hover/stage:pointer-events-auto group-hover/stage:scale-100 group-hover/stage:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:scale-100 [@media(hover:none)]:opacity-85"
              >
                <ChevronLeft
                  className="size-3.5 -translate-x-[0.5px]"
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                aria-label={locale.nextSlide}
                onClick={(e) => {
                  e.stopPropagation();
                  onNext();
                }}
                className="pointer-events-none absolute right-2.5 top-1/2 z-20 inline-flex size-7 -translate-y-1/2 scale-90 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/30 text-white opacity-0 shadow-sm backdrop-blur-md transition-all duration-200 ease-out hover:scale-105 hover:bg-black/55 active:scale-95 focus-visible:pointer-events-auto focus-visible:scale-100 focus-visible:opacity-100 group-hover/stage:pointer-events-auto group-hover/stage:scale-100 group-hover/stage:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:scale-100 [@media(hover:none)]:opacity-85"
              >
                <ChevronRight
                  className="size-3.5 translate-x-[0.5px]"
                  aria-hidden="true"
                />
              </button>
            </>
          )}

          {/* Minimalist floating pagination dots (no background capsule; fixed size, highlight-only active state) */}
          {!work.isVideo && totalSlides > 1 && (
            <div
              role="tablist"
              aria-label="Slide indicators"
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-3.5 left-1/2 z-20 flex max-w-[85%] -translate-x-1/2 items-center gap-2"
            >
              {imageSlides.map((item, idx) => {
                const isCurrent = idx === slideIndex;
                return (
                  <button
                    key={`${work.slug}-dot-${item.index ?? idx}`}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`${work.displayTitle} ${idx + 1} / ${totalSlides}`}
                    onClick={() => onSelectSlide(idx)}
                    className={cn(
                      'size-1.5 cursor-pointer rounded-full transition-colors duration-200',
                      isCurrent
                        ? 'bg-white shadow-[0_1px_3px_rgba(0,0,0,0.45)]'
                        : 'bg-white/45 shadow-[0_1px_2px_rgba(0,0,0,0.3)] hover:bg-white/80'
                    )}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Original Image Viewer (Xiaohongshu-style click-to-inspect uncropped original) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {zoomOpen && activeSlide?.url && (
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
                onClick={() => setZoomOpen(false)}
                className="fixed inset-0 z-[80] flex cursor-zoom-out items-center justify-center bg-white/75 p-4 backdrop-blur-2xl dark:bg-zinc-950/75 sm:p-8"
              >
                {/* Top-right controls: open raw URL in new tab + close */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="fixed right-4 top-4 z-10 flex items-center gap-2"
                >
                  <a
                    href={activeSlide.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={locale.openOriginal}
                    className="inline-flex size-9 items-center justify-center rounded-full border border-border/80 bg-background/80 text-foreground shadow-sm backdrop-blur-md transition-colors hover:bg-background dark:border-white/15 dark:bg-zinc-900/75 dark:text-white dark:hover:bg-zinc-900"
                  >
                    <ExternalLink className="size-4" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    aria-label={locale.close}
                    onClick={() => setZoomOpen(false)}
                    className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-background/80 text-foreground shadow-sm backdrop-blur-md transition-colors hover:bg-background dark:border-white/15 dark:bg-zinc-900/75 dark:text-white dark:hover:bg-zinc-900"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Prev / Next arrows inside fullscreen viewer */}
                {totalSlides > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={locale.prevSlide}
                      onClick={(e) => {
                        e.stopPropagation();
                        onPrev();
                      }}
                      className="fixed left-4 top-1/2 z-10 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-background/80 text-foreground shadow-sm backdrop-blur-md transition-all hover:scale-105 hover:bg-background dark:border-white/15 dark:bg-zinc-900/75 dark:text-white dark:hover:bg-zinc-900"
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={locale.nextSlide}
                      onClick={(e) => {
                        e.stopPropagation();
                        onNext();
                      }}
                      className="fixed right-4 top-1/2 z-10 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-background/80 text-foreground shadow-sm backdrop-blur-md transition-all hover:scale-105 hover:bg-background dark:border-white/15 dark:bg-zinc-900/75 dark:text-white dark:hover:bg-zinc-900"
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                  </>
                )}

                <motion.img
                  key={`zoom-${work.slug}-${slideIndex}`}
                  src={activeSlide.url}
                  alt={activeSlide.alt || work.displayTitle}
                  initial={{ scale: 0.96, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.96, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  draggable={false}
                  onClick={() => setZoomOpen(false)}
                  className="max-h-[92dvh] max-w-[94vw] cursor-zoom-out select-none rounded-lg object-contain shadow-2xl"
                />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
