/**
 * [INPUT]: 依赖 react、next/link、lucide-react、src/lib/i18n.ts、src/components/* 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 WorkDetailView 分屏编辑部作品详情页组件（63% 全铺满媒体画布 + 37% 元数据/按需双语提示词/工具栏）
 * [POS]: src/components 的 /works/[slug] 独立路由视图层，与主画廊 FLIP 分屏灯箱视觉同构
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  Link2,
} from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { PromptPanel } from '@/components/prompt-panel';
import { WorkMediaStage } from '@/components/work-media-stage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ORIGINAL_SITE_URL } from '@/lib/i18n';
import type { WorkDetailItem } from '@/types/portfolio';

interface WorkDetailViewProps {
  work: WorkDetailItem;
}

export function WorkDetailView({ work }: WorkDetailViewProps) {
  const { locale, copyText } = useAppContext();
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
          className="grid grid-cols-1 overflow-hidden rounded-2xl bg-background ring-1 ring-border lg:grid-cols-[minmax(0,63%)_minmax(0,37%)]"
        >
          {/* Left Media Stage (Xiaohongshu full-bleed stage) */}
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
            className="h-auto w-full [aspect-ratio:var(--stage-aspect)] lg:h-[min(82dvh,820px)] lg:[aspect-ratio:auto]"
          />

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
