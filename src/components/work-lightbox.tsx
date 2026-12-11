/**
 * [INPUT]: 依赖 react、@radix-ui/react-dialog、motion/react、lucide-react、src/lib/i18n.ts、src/components/ui/*、src/components/work-media-stage.tsx、src/components/prompt-panel.tsx 与 src/components/providers.tsx
 * [OUTPUT]: 导出 WorkLightbox 小红书风格卡片原点 FLIP 弹簧分屏灯箱（外置极简关闭钮、左侧全铺满点击看原图、右侧纯净标题/标签/双语提示词/原网站与上下组切换）
 * [POS]: src/components 的主画廊详情弹窗层，支持图片与视频轮播、滚轮/触控/键盘切换、按需双语提示词与上下组作品切换
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Film, Sparkles, X } from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { PromptPanel } from '@/components/prompt-panel';
import { WorkMediaStage } from '@/components/work-media-stage';
import type { CardOriginRect } from '@/components/work-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ORIGINAL_SITE_URL } from '@/lib/i18n';
import { getStudioLocale } from '@/lib/studio-i18n';
import type { WorkListItem } from '@/types/portfolio';

interface WorkLightboxProps {
  work: WorkListItem | null;
  originRect: CardOriginRect | null;
  hasPrevWork: boolean;
  hasNextWork: boolean;
  onPrevWork: () => void;
  onNextWork: () => void;
  onClose: () => void;
  inlinePrompt?: { promptZh: string | null; promptEn: string | null } | null;
  onRemixWork?: (work: WorkListItem, promptText: string | null) => void;
  onUseAsFirstFrame?: (imageUrl: string, promptText: string | null) => void;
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
  inlinePrompt = null,
  onRemixWork,
  onUseAsFirstFrame,
}: WorkLightboxProps) {
  const { lang, locale, copyText } = useAppContext();
  const studioLocale = getStudioLocale(lang);
  const loadedPromptRef = useRef<string | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState(0);
  const [copiedSignal, setCopiedSignal] = useState(0);

  const imageSlides = useMemo(
    () => (work ? work.media.filter((m) => m.mediaType !== 'video') : []),
    [work]
  );

  const totalSlides = work?.isVideo ? 1 : imageSlides.length;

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
            {/* Subtle low-opacity dimmed backdrop (no Gaussian blur on detail modal) */}
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                key="lightbox-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="fixed inset-0 z-50 bg-black/22 overscroll-contain dark:bg-black/48"
              />
            </DialogPrimitive.Overlay>

            {/* Xiaohongshu-style floating backdrop close button (outside modal card) */}
            <motion.button
              type="button"
              aria-label={locale.close}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onClick={onClose}
              className="fixed left-4 top-4 z-[60] hidden size-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/35 text-white backdrop-blur-md transition-all hover:scale-105 hover:bg-black/60 sm:inline-flex"
            >
              <X className="size-4" aria-hidden="true" />
            </motion.button>

            {/* Centered Viewport Wrapper */}
            <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5">
              <DialogPrimitive.Content
                asChild
                forceMount
                onPointerDownOutside={(e) => {
                  if (document.querySelector('[data-original-viewer="true"]')) {
                    e.preventDefault();
                  }
                }}
                onFocusOutside={(e) => {
                  if (document.querySelector('[data-original-viewer="true"]')) {
                    e.preventDefault();
                  }
                }}
                onInteractOutside={(e) => {
                  if (document.querySelector('[data-original-viewer="true"]')) {
                    e.preventDefault();
                  }
                }}
                onEscapeKeyDown={(e) => {
                  if (document.querySelector('[data-original-viewer="true"]')) {
                    e.preventDefault();
                  }
                }}
              >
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
                    onSelectSlide={(idx, instant) => {
                      setDirection(instant ? 0 : idx > slideIndex ? 1 : -1);
                      setSlideIndex(idx);
                    }}
                    enableWheel
                    className="h-auto w-full shrink-0 [aspect-ratio:var(--stage-aspect)] lg:h-full lg:[aspect-ratio:auto]"
                  />

                  {/* Right Detail Pane (~37%, clean Xiaohongshu-style content column) */}
                  <motion.aside
                    key={`${work.slug}-sidebar`}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.22, delay: 0.08, ease: 'easeOut' }}
                    className="flex shrink-0 flex-col border-t border-border bg-background lg:min-h-0 lg:shrink lg:overflow-hidden lg:border-l lg:border-t-0"
                  >
                    {/* Detail Content (desktop: PromptPanel flex-fills remaining height; mobile: natural flow) */}
                    <div className="flex flex-col gap-4 p-4 sm:p-5 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
                      <div className="shrink-0 space-y-2">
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

                      {/* On-demand Bilingual Prompt Card (Photos & Videos) */}
                      <PromptPanel
                        slug={work.slug}
                        hasPrompt={work.hasPrompt}
                        promptSource={work.promptSource}
                        inlinePrompt={inlinePrompt}
                        onPromptReady={handlePromptReady}
                        copiedSignal={copiedSignal}
                      />

                      {/* Workbench Handoff Actions: Remix & Send to Video First Frame */}
                      {(onRemixWork || (!work.isVideo && onUseAsFirstFrame)) && (
                        <div className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-2">
                          {onRemixWork && (
                            <Button
                              type="button"
                              variant="default"
                              size="sm"
                              className="w-full gap-1.5 text-xs"
                              onClick={() =>
                                onRemixWork(work, loadedPromptRef.current)
                              }
                            >
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{studioLocale.actionRemix}</span>
                            </Button>
                          )}
                          {!work.isVideo && onUseAsFirstFrame && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full gap-1.5 text-xs"
                              onClick={() => {
                                const currentImgUrl =
                                  imageSlides[slideIndex]?.url || work.coverUrl;
                                if (currentImgUrl) {
                                  onUseAsFirstFrame(
                                    currentImgUrl,
                                    loadedPromptRef.current
                                  );
                                }
                              }}
                            >
                              <Film className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="truncate">
                                {studioLocale.actionToVideo}
                              </span>
                            </Button>
                          )}
                        </div>
                      )}

                      {!work.slug.startsWith('creation-') && (
                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                          className="w-full shrink-0 justify-between"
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
                      )}
                    </div>

                    {/* Bottom Prev / Next Work Navigation */}
                    <div className="sticky bottom-0 z-20 grid shrink-0 grid-cols-2 gap-2 bg-background/95 px-4 pb-3.5 pt-1 backdrop-blur-sm sm:px-5 sm:pb-4 lg:static lg:bg-background lg:pt-0 lg:backdrop-blur-none">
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
