/**
 * [INPUT]: 依赖 react、next/link、motion/react、lucide-react、src/components/* 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 WorkDetailView 分屏编辑部作品详情页组件（63% 主题自适应画布轮播/视频播放器 + 37% 元数据/按需双语提示词/工具栏）
 * [POS]: src/components 的 /works/[slug] 独立路由视图层，与主画廊 FLIP 分屏灯箱视觉同构
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Link2,
} from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { PromptPanel } from '@/components/prompt-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import type { WorkDetailItem } from '@/types/portfolio';

interface WorkDetailViewProps {
  work: WorkDetailItem;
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

export function WorkDetailView({ work }: WorkDetailViewProps) {
  const { locale, copyText } = useAppContext();
  const touchStartX = useRef<number | null>(null);
  const loadedPromptRef = useRef<string | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState(0);
  const [copiedSignal, setCopiedSignal] = useState(0);

  const imageSlides = useMemo(
    () => work.media.filter((m) => m.mediaType !== 'video'),
    [work.media]
  );

  const totalSlides = work.isVideo ? 1 : imageSlides.length;
  const activeSlide = !work.isVideo
    ? imageSlides[slideIndex] ?? imageSlides[0]
    : undefined;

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

  useEffect(() => {
    if (work.isVideo || imageSlides.length <= 1) return;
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
  }, [work.isVideo, imageSlides, slideIndex]);

  useEffect(() => {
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
  }, [work.isVideo, totalSlides, goPrev, goNext, copyText, locale.copiedPrompt]);

  const handlePromptReady = useCallback((promptText: string | null) => {
    loadedPromptRef.current = promptText;
  }, []);

  const originalMediaUrl = work.isVideo
    ? work.videoUrl || work.coverUrl
    : activeSlide?.url || work.coverUrl || '';

  const handleCopyDeepLink = () => {
    const fullUrl = `${window.location.origin}/works/${encodeURIComponent(work.slug)}`;
    void copyText(fullUrl, locale.linkCopied);
  };

  const backHref = work.isVideo ? '/works#video' : '/works';

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-16 pt-6 sm:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 font-mono text-xs tracking-wide text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale.backToGallery}</span>
          </Link>

          <div className="flex items-center gap-2">
            {work.prevSlug && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/works/${encodeURIComponent(work.prevSlug)}`}>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{locale.prevWork}</span>
                </Link>
              </Button>
            )}
            {work.nextSlug && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/works/${encodeURIComponent(work.nextSlug)}`}>
                  <span>{locale.nextWork}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
        </div>

        <article
          onContextMenu={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest('pre')) return;
            e.preventDefault();
          }}
          className="grid grid-cols-1 overflow-hidden rounded-2xl border border-border bg-background lg:grid-cols-[minmax(0,63%)_minmax(0,37%)]"
        >
          {/* Left Media Stage (theme-adaptive: gallery light matte / dark obsidian) */}
          <div className="relative flex min-w-0 flex-col bg-muted/60 text-foreground dark:bg-zinc-950 dark:text-zinc-50">
            {!work.isVideo && totalSlides > 0 && (
              <div
                aria-live="polite"
                className="pointer-events-none absolute right-3.5 top-3.5 z-20 rounded-full border border-border/80 bg-background/80 px-2.5 py-1 font-mono text-[11px] tabular-nums tracking-wider text-foreground backdrop-blur-md dark:border-white/15 dark:bg-zinc-950/70 dark:text-zinc-100"
              >
                {padTwo(slideIndex + 1)} / {padTwo(totalSlides)}
              </div>
            )}

            <div
              className="relative flex min-h-[54dvh] flex-1 items-center justify-center overflow-hidden p-4 sm:min-h-[66dvh] sm:p-6 touch-pan-y"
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
                  if (delta > 0) goPrev();
                  else goNext();
                }
              }}
            >
              {work.isVideo && work.videoUrl ? (
                <video
                  src={work.videoUrl}
                  poster={work.coverUrl || undefined}
                  width={work.coverWidth}
                  height={work.coverHeight}
                  controls
                  playsInline
                  autoPlay
                  loop
                  className="max-h-[72dvh] max-w-full object-contain"
                />
              ) : (
                <AnimatePresence mode="wait" custom={direction} initial={false}>
                  {activeSlide?.url && (
                    <motion.img
                      key={`${work.slug}-${slideIndex}`}
                      custom={direction}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      src={activeSlide.url}
                      alt={activeSlide.alt || work.displayTitle}
                      width={activeSlide.width || work.coverWidth}
                      height={activeSlide.height || work.coverHeight}
                      fetchPriority="high"
                      draggable={false}
                      decoding="sync"
                      className="max-h-[72dvh] max-w-full select-none object-contain"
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
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/80 bg-background/80 text-foreground backdrop-blur-md transition-all group-hover/nav:scale-105 group-hover/nav:border-foreground/50 dark:border-white/15 dark:bg-zinc-950/65 dark:text-zinc-100 dark:group-hover/nav:border-white/55">
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={locale.nextSlide}
                    onClick={goNext}
                    className="group/nav absolute inset-y-0 right-0 flex w-1/3 cursor-pointer items-center justify-end px-3 focus-visible:outline-none"
                  >
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/80 bg-background/80 text-foreground backdrop-blur-md transition-all group-hover/nav:scale-105 group-hover/nav:border-foreground/50 dark:border-white/15 dark:bg-zinc-950/65 dark:text-zinc-100 dark:group-hover/nav:border-white/55">
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </button>
                </>
              )}
            </div>

            {!work.isVideo && totalSlides > 1 && (
              <div className="border-t border-border bg-surface/95 px-4 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-950/95">
                <div
                  className="no-scrollbar mx-auto flex max-w-full items-center justify-center gap-1.5 overflow-x-auto py-0.5"
                  role="list"
                  aria-label="Thumbnails"
                >
                  {imageSlides.map((item, idx) => {
                    const isCurrent = idx === slideIndex;
                    return (
                      <button
                        key={`${work.slug}-detail-thumb-${idx}`}
                        type="button"
                        aria-label={`${work.displayTitle} ${idx + 1} / ${totalSlides}`}
                        aria-pressed={isCurrent}
                        onClick={() => {
                          setDirection(idx > slideIndex ? 1 : -1);
                          setSlideIndex(idx);
                        }}
                        className={cn(
                          'relative h-12 w-9 shrink-0 cursor-pointer overflow-hidden rounded-sm bg-muted transition-opacity dark:bg-zinc-900',
                          isCurrent ? 'opacity-100' : 'opacity-45 hover:opacity-85'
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
                            layoutId="detail-active-thumb"
                            transition={{
                              type: 'spring',
                              stiffness: 520,
                              damping: 34,
                            }}
                            className="pointer-events-none absolute inset-0 rounded-sm ring-2 ring-inset ring-foreground dark:ring-white"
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

          {/* Right Detail Sidebar */}
          <aside className="flex flex-col gap-5 border-t border-border bg-background p-5 sm:p-6 lg:border-l lg:border-t-0">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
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

              <h1 className="font-sans text-2xl font-medium tracking-tight text-foreground">
                {work.displayTitle}
              </h1>

              {work.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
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

            <PromptPanel
              slug={work.slug}
              hasPrompt={work.hasPrompt}
              promptSource={work.promptSource}
              onPromptReady={handlePromptReady}
              copiedSignal={copiedSignal}
            />

            <div className="mt-auto space-y-2 pt-3">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyDeepLink}
                  className="justify-between"
                >
                  <span className="truncate">{locale.copyLink}</span>
                  <Link2 className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                </Button>

                {originalMediaUrl && (
                  <Button
                    variant="outline"
                    size="sm"
                    asChild
                    className="justify-between"
                  >
                    <a
                      href={originalMediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="truncate">{locale.openOriginal}</span>
                      <ExternalLink
                        className="h-3.5 w-3.5 shrink-0 opacity-70"
                        aria-hidden="true"
                      />
                    </a>
                  </Button>
                )}
              </div>
            </div>
          </aside>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
