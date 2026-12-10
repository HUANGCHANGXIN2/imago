/**
 * [INPUT]: 依赖 react、@radix-ui/react-dialog、motion/react、lucide-react、src/components/ui/*、src/components/prompt-panel.tsx 与 src/components/providers.tsx
 * [OUTPUT]: 导出 WorkLightbox 卡片原点 FLIP 弹簧分屏灯箱（从点击卡片中心绽放并在关闭时平滑回弹归位）
 * [POS]: src/components 的主画廊详情弹窗层，支持轮播方向滑切、滚轮/触控/键盘切换、按需 Neon 提示词与上下组作品切换
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  Link2,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { PromptPanel } from '@/components/prompt-panel';
import type { CardOriginRect } from '@/components/work-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { WorkListItem } from '@/types/portfolio';

interface WorkLightboxProps {
  work: WorkListItem | null;
  originRect: CardOriginRect | null;
  hasPrevWork: boolean;
  hasNextWork: boolean;
  onPrevWork: () => void;
  onNextWork: () => void;
  onClose: () => void;
}

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 28 : direction < 0 ? -28 : 0,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -28 : direction < 0 ? 28 : 0,
    opacity: 0,
  }),
};

function computeFlipVector(rect: CardOriginRect | null) {
  if (!rect || typeof window === 'undefined') {
    return { x: 0, y: 18, scale: 0.94 };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const modalWidth = Math.min(1060, vw * 0.92);
  const cardCenterX = rect.left + rect.width / 2;
  const cardCenterY = rect.top + rect.height / 2;
  const dx = cardCenterX - vw / 2;
  const dy = cardCenterY - vh / 2;
  const rawScale = rect.width / Math.max(modalWidth, 320);
  const scale = Math.max(0.24, Math.min(0.68, rawScale));
  return { x: dx, y: dy, scale };
}

export function WorkLightbox({
  work,
  originRect,
  hasPrevWork,
  hasNextWork,
  onPrevWork,
  onNextWork,
  onClose,
}: WorkLightboxProps) {
  const { locale, copyText } = useAppContext();
  const touchStartX = useRef<number | null>(null);
  const wheelLockRef = useRef<number>(0);
  const loadedPromptRef = useRef<string | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState(0);
  const [copiedSignal, setCopiedSignal] = useState(0);

  const imageSlides = useMemo(
    () => (work ? work.media.filter((m) => m.mediaType !== 'video') : []),
    [work]
  );

  const totalSlides = work?.isVideo ? 1 : imageSlides.length;
  const activeSlide = !work?.isVideo
    ? imageSlides[slideIndex] ?? imageSlides[0]
    : undefined;

  useEffect(() => {
    setSlideIndex(0);
    setDirection(0);
    loadedPromptRef.current = null;
  }, [work?.slug]);

  // Preload adjacent full-resolution images
  useEffect(() => {
    if (!work || work.isVideo || imageSlides.length <= 1) return;
    const neighbors = [
      (slideIndex + 1) % imageSlides.length,
      (slideIndex - 1 + imageSlides.length) % imageSlides.length,
    ];
    for (const idx of neighbors) {
      const url = imageSlides[idx]?.url;
      if (url) {
        const img = new Image();
        img.src = url;
      }
    }
  }, [work, imageSlides, slideIndex]);

  const goPrev = useCallback(() => {
    if (totalSlides <= 1) return;
    setDirection(-1);
    setSlideIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  const goNext = useCallback(() => {
    if (totalSlides <= 1) return;
    setDirection(1);
    setSlideIndex((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  // Keyboard shortcuts: ArrowLeft / ArrowRight / C (copy prompt)
  useEffect(() => {
    if (!work) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!work.isVideo && totalSlides > 1) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrev();
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNext();
          return;
        }
      }
      if (
        (e.key === 'c' || e.key === 'C') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        loadedPromptRef.current
      ) {
        e.preventDefault();
        void copyText(loadedPromptRef.current, locale.copiedPrompt);
        setCopiedSignal((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [work, totalSlides, goPrev, goNext, copyText, locale.copiedPrompt]);

  const handlePromptReady = useCallback((promptText: string | null) => {
    loadedPromptRef.current = promptText;
  }, []);

  const originalMediaUrl = work?.isVideo
    ? work.videoUrl || work.coverUrl
    : activeSlide?.url || work?.coverUrl || '';

  const handleCopyDeepLink = () => {
    if (!work) return;
    const fullUrl = `${window.location.origin}/works/${encodeURIComponent(work.slug)}`;
    void copyText(fullUrl, locale.linkCopied);
  };

  const flip = computeFlipVector(originRect);

  return (
    <DialogPrimitive.Root
      open={Boolean(work)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AnimatePresence>
        {work && (
          <DialogPrimitive.Portal forceMount>
            {/* Translucent dimmed backdrop with smooth fade */}
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                key="lightbox-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[3px] overscroll-contain"
              />
            </DialogPrimitive.Overlay>

            {/* Centered Viewport Wrapper */}
            <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
              <DialogPrimitive.Content asChild forceMount>
                <motion.div
                  key="lightbox-shell"
                  initial={{
                    x: flip.x,
                    y: flip.y,
                    scale: flip.scale,
                    opacity: 0.35,
                  }}
                  animate={{
                    x: 0,
                    y: 0,
                    scale: 1,
                    opacity: 1,
                  }}
                  exit={{
                    x: flip.x,
                    y: flip.y,
                    scale: flip.scale,
                    opacity: 0,
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 360,
                    damping: 32,
                    mass: 0.85,
                  }}
                  onContextMenu={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('pre')) return;
                    e.preventDefault();
                  }}
                  className="pointer-events-auto grid h-[min(86dvh,820px)] w-[min(92vw,1060px)] grid-cols-1 grid-rows-[minmax(0,52dvh)_minmax(0,1fr)] overflow-hidden rounded-2xl border border-border bg-background text-foreground shadow-2xl outline-none overscroll-contain lg:grid-cols-[minmax(0,63%)_minmax(0,37%)] lg:grid-rows-1"
                >
                  {/* Left Media Stage (~63%, full-bleed dark canvas) */}
                  <div className="relative flex min-h-0 min-w-0 flex-col bg-zinc-950 text-zinc-50 lg:rounded-l-2xl">
                    {/* Top-right floating 01 / 04 pill counter */}
                    {!work.isVideo && totalSlides > 0 && (
                      <div
                        aria-live="polite"
                        className="pointer-events-none absolute right-3.5 top-3.5 z-20 rounded-full border border-white/15 bg-zinc-950/70 px-2.5 py-1 font-mono text-[11px] tabular-nums tracking-wider text-zinc-100 backdrop-blur-md"
                      >
                        {padTwo(slideIndex + 1)} / {padTwo(totalSlides)}
                      </div>
                    )}

                    <div
                      className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-5 touch-pan-y"
                      onTouchStart={(e) => {
                        touchStartX.current = e.touches[0]?.clientX ?? null;
                      }}
                      onTouchEnd={(e) => {
                        if (
                          touchStartX.current === null ||
                          work.isVideo ||
                          totalSlides <= 1
                        ) {
                          return;
                        }
                        const endX =
                          e.changedTouches[0]?.clientX ?? touchStartX.current;
                        const delta = endX - touchStartX.current;
                        touchStartX.current = null;
                        if (Math.abs(delta) > 40) {
                          if (delta > 0) goPrev();
                          else goNext();
                        }
                      }}
                      onWheel={(e) => {
                        if (work.isVideo || totalSlides <= 1) return;
                        if (Math.abs(e.deltaX) < 32) return;
                        const now = Date.now();
                        if (now - wheelLockRef.current < 320) return;
                        wheelLockRef.current = now;
                        if (e.deltaX > 0) goNext();
                        else goPrev();
                      }}
                    >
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
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <AnimatePresence
                          mode="wait"
                          custom={direction}
                          initial={false}
                        >
                          {activeSlide?.url && (
                            <motion.img
                              key={`${work.slug}-${slideIndex}`}
                              custom={direction}
                              variants={slideVariants}
                              initial="enter"
                              animate="center"
                              exit="exit"
                              transition={{
                                duration: 0.22,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              src={activeSlide.url}
                              alt={activeSlide.alt || work.displayTitle}
                              width={activeSlide.width || work.coverWidth}
                              height={activeSlide.height || work.coverHeight}
                              draggable={false}
                              decoding="sync"
                              className="max-h-full max-w-full select-none object-contain"
                            />
                          )}
                        </AnimatePresence>
                      )}

                      {!work.isVideo && totalSlides > 1 && (
                        <>
                          <button
                            type="button"
                            aria-label={locale.prevSlide}
                            onClick={goPrev}
                            className="group/nav absolute inset-y-0 left-0 flex w-1/3 cursor-pointer items-center justify-start px-3 focus-visible:outline-none"
                          >
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-zinc-950/65 text-zinc-100 opacity-85 backdrop-blur-md transition-all group-hover/nav:scale-105 group-hover/nav:border-white/55 group-hover/nav:opacity-100">
                              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={locale.nextSlide}
                            onClick={goNext}
                            className="group/nav absolute inset-y-0 right-0 flex w-1/3 cursor-pointer items-center justify-end px-3 focus-visible:outline-none"
                          >
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-zinc-950/65 text-zinc-100 opacity-85 backdrop-blur-md transition-all group-hover/nav:scale-105 group-hover/nav:border-white/55 group-hover/nav:opacity-100">
                              <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </span>
                          </button>
                        </>
                      )}
                    </div>

                    {/* Bottom Mini-Thumbnail Filmstrip */}
                    {!work.isVideo && totalSlides > 1 && (
                      <div className="border-t border-zinc-800/80 bg-zinc-950/95 px-3 py-2">
                        <div
                          className="no-scrollbar mx-auto flex max-w-full items-center justify-center gap-1.5 overflow-x-auto py-0.5"
                          role="list"
                          aria-label="Thumbnails"
                        >
                          {imageSlides.map((item, idx) => {
                            const isCurrent = idx === slideIndex;
                            return (
                              <button
                                key={`${work.slug}-thumb-${idx}`}
                                type="button"
                                aria-label={`${work.displayTitle} ${idx + 1} / ${totalSlides}`}
                                aria-pressed={isCurrent}
                                onClick={() => {
                                  setDirection(idx > slideIndex ? 1 : -1);
                                  setSlideIndex(idx);
                                }}
                                className={cn(
                                  'relative h-12 w-9 shrink-0 cursor-pointer overflow-hidden rounded-sm bg-zinc-900 transition-opacity',
                                  isCurrent
                                    ? 'opacity-100'
                                    : 'opacity-45 hover:opacity-85'
                                )}
                              >
                                <img
                                  src={item.thumbUrl}
                                  alt=""
                                  draggable={false}
                                  loading="lazy"
                                  decoding="async"
                                  className="h-full w-full object-cover"
                                />
                                {isCurrent && (
                                  <motion.span
                                    layoutId="active-thumb"
                                    transition={{
                                      type: 'spring',
                                      stiffness: 520,
                                      damping: 34,
                                    }}
                                    className="pointer-events-none absolute inset-0 rounded-sm ring-2 ring-inset ring-white"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Detail Pane (~37%, staggered micro-fade entrance) */}
                  <motion.aside
                    key={`${work.slug}-sidebar`}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.22, delay: 0.08, ease: 'easeOut' }}
                    className="flex min-h-0 flex-col border-t border-border bg-background lg:border-l lg:border-t-0"
                  >
                    {/* Sticky Top Utility Bar */}
                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="secondary"
                          className="rounded-sm px-1.5 py-0 font-mono text-[10px] tabular-nums"
                        >
                          #{work.no}
                        </Badge>
                        {work.date && (
                          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                            {work.date}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={handleCopyDeepLink}
                              aria-label={locale.copyLink}
                              className="h-8 w-8 rounded-full"
                            >
                              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{locale.copyLink}</TooltipContent>
                        </Tooltip>

                        {originalMediaUrl && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                asChild
                                className="h-8 w-8 rounded-full"
                              >
                                <a
                                  href={originalMediaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={locale.openOriginal}
                                >
                                  <ExternalLink
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </a>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>{locale.openOriginal}</TooltipContent>
                          </Tooltip>
                        )}

                        <DialogPrimitive.Close asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label={locale.close}
                            className="ml-1 h-8 w-8 rounded-full transition-transform duration-300 hover:rotate-90"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </DialogPrimitive.Close>
                      </div>
                    </div>

                    {/* Scrollable Detail Content */}
                    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 overscroll-contain sm:p-5">
                      <div className="space-y-2">
                        <DialogPrimitive.Title className="font-sans text-lg font-medium leading-snug tracking-tight text-foreground sm:text-xl">
                          {work.displayTitle}
                        </DialogPrimitive.Title>
                        <DialogPrimitive.Description className="sr-only">
                          {work.displayTitle}
                        </DialogPrimitive.Description>

                        {work.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {work.tags.map((tag) => (
                              <Badge
                                key={tag}
                                variant="outline"
                                className="pointer-events-none font-mono text-[10px]"
                              >
                                {locale.tags[tag] ?? tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>

                      <Separator />

                      {/* On-demand Neon Prompt Card */}
                      <PromptPanel
                        slug={work.slug}
                        hasPrompt={work.hasPrompt}
                        onPromptReady={handlePromptReady}
                        copiedSignal={copiedSignal}
                      />

                      {work.driveFolderUrl && (
                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                          className="w-full justify-between"
                        >
                          <a
                            href={work.driveFolderUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <span>{locale.driveArchive}</span>
                            <FolderOpen
                              className="h-3.5 w-3.5 opacity-70"
                              aria-hidden="true"
                            />
                          </a>
                        </Button>
                      )}
                    </div>

                    {/* Bottom Prev / Next Work Navigation */}
                    <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border px-4 py-3 sm:px-5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!hasPrevWork}
                        onClick={onPrevWork}
                        className="justify-start gap-1.5"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="truncate">{locale.prevWork}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!hasNextWork}
                        onClick={onNextWork}
                        className="justify-end gap-1.5"
                      >
                        <span className="truncate">{locale.nextWork}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </motion.aside>
                </motion.div>
              </DialogPrimitive.Content>
            </div>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
