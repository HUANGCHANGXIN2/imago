/**
 * [INPUT]: 依赖 react、@radix-ui/react-dialog、motion/react、lucide-react、src/lib/i18n.ts、src/components/ui/*、src/components/work-media-stage.tsx、src/components/prompt-panel.tsx 与 src/components/providers.tsx
 * [OUTPUT]: 导出 WorkLightbox 卡片原点 FLIP 弹簧分屏灯箱（从点击卡片中心绽放并在关闭时平滑回弹归位）
 * [POS]: src/components 的主画廊详情弹窗层，支持图片与视频轮播、滚轮/触控/键盘切换、按需双语提示词与上下组作品切换
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  Link2,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { PromptPanel } from '@/components/prompt-panel';
import { WorkMediaStage } from '@/components/work-media-stage';
import type { CardOriginRect } from '@/components/work-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ORIGINAL_SITE_URL } from '@/lib/i18n';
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
                className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[3px] overscroll-contain dark:bg-black/55"
              />
            </DialogPrimitive.Overlay>

            {/* Centered Viewport Wrapper */}
            <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5">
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
                  className="pointer-events-auto flex max-h-[92dvh] w-[min(95vw,640px)] flex-col overflow-y-auto rounded-2xl bg-background text-foreground shadow-2xl ring-1 ring-black/10 outline-none overscroll-contain dark:ring-white/12 lg:grid lg:h-[min(86dvh,820px)] lg:max-h-none lg:w-[min(92vw,1060px)] lg:grid-cols-[minmax(0,63%)_minmax(0,37%)] lg:grid-rows-1 lg:overflow-hidden"
                >
                  {/* Left Media Stage (mobile: natural photo aspect for 100% uncropped view; desktop: 63% full-height stage) */}
                  <WorkMediaStage
                    work={work}
                    imageSlides={imageSlides}
                    slideIndex={slideIndex}
                    direction={direction}
                    onPrev={goPrev}
                    onNext={goNext}
                    onSelectSlide={(idx) => {
                      setDirection(idx > slideIndex ? 1 : -1);
                      setSlideIndex(idx);
                    }}
                    enableWheel
                    className="h-auto w-full shrink-0 [aspect-ratio:var(--stage-aspect)] lg:h-full lg:[aspect-ratio:auto]"
                  />

                  {/* Right Detail Pane (~37%, staggered micro-fade entrance) */}
                  <motion.aside
                    key={`${work.slug}-sidebar`}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.22, delay: 0.08, ease: 'easeOut' }}
                    className="flex shrink-0 flex-col border-t border-border bg-background lg:min-h-0 lg:shrink lg:overflow-hidden lg:border-l lg:border-t-0"
                  >
                    {/* Sticky Top Utility Bar */}
                    <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-2 border-b border-border bg-background/95 px-4 py-2.5 backdrop-blur-sm sm:px-5 sm:py-3 lg:static lg:bg-background lg:backdrop-blur-none">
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
                    <div className="flex flex-col gap-4 p-4 sm:p-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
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

                      {/* On-demand Bilingual Prompt Card (Photos & Videos) */}
                      <PromptPanel
                        slug={work.slug}
                        hasPrompt={work.hasPrompt}
                        promptSource={work.promptSource}
                        onPromptReady={handlePromptReady}
                        copiedSignal={copiedSignal}
                      />

                      <Button
                        variant="outline"
                        size="sm"
                        asChild
                        className="w-full justify-between"
                      >
                        <a
                          href={ORIGINAL_SITE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span>{locale.visitOriginalSite}</span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              alexselin.com
                            </span>
                          </span>
                          <ArrowUpRight
                            className="h-3.5 w-3.5 shrink-0 opacity-70"
                            aria-hidden="true"
                          />
                        </a>
                      </Button>
                    </div>

                    {/* Bottom Prev / Next Work Navigation */}
                    <div className="sticky bottom-0 z-20 grid shrink-0 grid-cols-2 gap-2 border-t border-border bg-background/95 px-4 py-2.5 backdrop-blur-sm sm:px-5 sm:py-3 lg:static lg:bg-background lg:backdrop-blur-none">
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
