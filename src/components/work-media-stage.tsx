/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/components/providers.tsx、src/lib/utils.ts 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 WorkMediaStage 小红书风格全铺满媒体画布组件（无闪白无缝切换、微缩 LQIP 高斯模糊渐显、悬停圆形切换钮、极简底部圆点与视频播放）
 * [POS]: src/components 的共享媒体展示舞台，被 WorkLightbox 与 WorkDetailView 共同复用以保证双端视觉同构
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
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
  onDecoded: (slide: WorkMediaItem) => void;
}

function SlideFrame({
  slide,
  fallbackTitle,
  fallbackWidth,
  fallbackHeight,
  onDecoded,
}: SlideFrameProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(() => decodedImageCache.has(slide.url));

  const slideWidth = slide.width || fallbackWidth || 900;
  const slideHeight = slide.height || fallbackHeight || 1200;
  const isWideLandscape = slideHeight > 0 && slideWidth / slideHeight > 1.15;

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
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      {isWideLandscape && (
        <img
          src={slide.thumbUrl || slide.url}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl"
        />
      )}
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
          'relative z-10 h-full w-full select-none transition-[opacity,filter] duration-300 ease-out motion-reduce:transition-none',
          isWideLandscape ? 'object-contain' : 'object-cover object-center',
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
  const touchStartX = useRef<number | null>(null);
  const wheelLockRef = useRef<number>(0);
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

  // Reset retained backdrop when switching to a different work
  useEffect(() => {
    setLastLoadedSlide(null);
    const firstUrl = imageSlides[0]?.url;
    setInitialLoaded(firstUrl ? decodedImageCache.has(firstUrl) : false);
  }, [work.slug, imageSlides]);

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

  const backdropWidth = lastLoadedSlide?.width || work.coverWidth || 900;
  const backdropHeight = lastLoadedSlide?.height || work.coverHeight || 1200;
  const isBackdropWide =
    backdropHeight > 0 && backdropWidth / backdropHeight > 1.15;

  return (
    <div
      className={cn(
        'group/stage relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-muted/60 text-foreground select-none touch-pan-y dark:bg-zinc-950 dark:text-zinc-50',
        className
      )}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || work.isVideo || totalSlides <= 1) {
          return;
        }
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const delta = endX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(delta) > 40) {
          if (delta > 0) onPrev();
          else onNext();
        }
      }}
      onWheel={
        enableWheel
          ? (e) => {
              if (work.isVideo || totalSlides <= 1) return;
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
      {/* Top-right floating slide counter (Xiaohongshu style: reveals on hover / touch) */}
      {!work.isVideo && totalSlides > 1 && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute right-3.5 top-3.5 z-20 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 font-mono text-[11px] tabular-nums tracking-wider text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover/stage:opacity-100 [@media(hover:none)]:opacity-100"
        >
          {padTwo(slideIndex + 1)} / {padTwo(totalSlides)}
        </div>
      )}

      {/* Full-bleed edge-to-edge Media Surface */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {work.isVideo && work.videoUrl ? (
          <>
            {work.coverBlurDataUrl && (
              <img
                src={work.coverBlurDataUrl}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-55 blur-2xl"
              />
            )}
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
              className="relative z-10 h-full w-full object-contain"
            />
          </>
        ) : (
          <>
            {/* Ambient Gaussian-blur LQIP underlayer before first slide paints */}
            {work.coverBlurDataUrl && !initialLoaded && (
              <img
                src={work.coverBlurDataUrl}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute inset-0 z-0 h-full w-full scale-110 object-cover object-center blur-2xl"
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
                  className={cn(
                    'pointer-events-none absolute inset-0 z-0 h-full w-full select-none',
                    isBackdropWide
                      ? 'object-contain'
                      : 'object-cover object-center'
                  )}
                />
              )}

            {/* Simultaneous edge-to-edge horizontal push transition (zero white flash gap) */}
            <AnimatePresence initial={false} custom={direction}>
              {activeSlide?.url && (
                <motion.div
                  key={`${work.slug}-${slideIndex}`}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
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
                    onDecoded={handleSlideDecoded}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        {/* Xiaohongshu-style circular prev/next arrows: hidden by default, reveal on image hover */}
        {!work.isVideo && totalSlides > 1 && (
          <>
            <button
              type="button"
              aria-label={locale.prevSlide}
              onClick={onPrev}
              className="pointer-events-none absolute left-3.5 top-1/2 z-20 inline-flex size-9 -translate-y-1/2 scale-90 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/30 text-white opacity-0 shadow-sm backdrop-blur-md transition-all duration-200 ease-out hover:scale-105 hover:bg-black/55 active:scale-95 focus-visible:pointer-events-auto focus-visible:scale-100 focus-visible:opacity-100 group-hover/stage:pointer-events-auto group-hover/stage:scale-100 group-hover/stage:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:scale-100 [@media(hover:none)]:opacity-85"
            >
              <ChevronLeft className="h-4.5 w-4.5 -translate-x-[0.5px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={locale.nextSlide}
              onClick={onNext}
              className="pointer-events-none absolute right-3.5 top-1/2 z-20 inline-flex size-9 -translate-y-1/2 scale-90 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/30 text-white opacity-0 shadow-sm backdrop-blur-md transition-all duration-200 ease-out hover:scale-105 hover:bg-black/55 active:scale-95 focus-visible:pointer-events-auto focus-visible:scale-100 focus-visible:opacity-100 group-hover/stage:pointer-events-auto group-hover/stage:scale-100 group-hover/stage:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:scale-100 [@media(hover:none)]:opacity-85"
            >
              <ChevronRight className="h-4.5 w-4.5 translate-x-[0.5px]" aria-hidden="true" />
            </button>
          </>
        )}

        {/* Minimalist floating pagination dots (no background capsule; fixed size, highlight-only active state) */}
        {!work.isVideo && totalSlides > 1 && (
          <div
            role="tablist"
            aria-label="Slide indicators"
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
  );
}
