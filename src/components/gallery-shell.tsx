/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/lib/i18n.ts、src/components/* 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 GalleryShell 主画廊工作室视图（命令搜索顶栏、编辑部 Masthead + KPI 条、图片/视频 2 项切换、3/4/5 列密度与排序、卡片原点 FLIP 灯箱）
 * [POS]: src/components 的 /works 主路由交互控制器，承接 SSR 首屏作品数据并提供零刷新切换体验
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, Search, X } from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { SiteHeader } from '@/components/site-header';
import {
  FilterToolbar,
  formatMediaHash,
  type MediaTab,
} from '@/components/filter-toolbar';
import { WorkCard, type CardOriginRect } from '@/components/work-card';
import { WorkLightbox } from '@/components/work-lightbox';
import { SiteFooter } from '@/components/site-footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BRAND_NAME } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
  GridDensity,
  SortMode,
  WorkListItem,
  WorksFacets,
} from '@/types/portfolio';

interface GalleryShellProps {
  initialWorks: WorkListItem[];
  initialFacets: WorksFacets;
}

function parseHashMediaTab(hash: string): MediaTab {
  const raw = hash.replace(/^#/, '').trim().toLowerCase();
  return raw === 'video' ? 'video' : 'photo';
}

function measureCardRect(slug: string): CardOriginRect | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLElement>(
    `[data-work-slug="${CSS.escape(slug)}"]`
  );
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

const DENSITY_GRID_CLASS: Record<GridDensity, string> = {
  3: 'grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-3',
  4: 'grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4',
  5: 'grid-cols-2 gap-3 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-5',
};

export function GalleryShell({
  initialWorks,
  initialFacets,
}: GalleryShellProps) {
  const { locale } = useAppContext();
  const [activeTab, setActiveTab] = useState<MediaTab>('photo');
  const [searchQuery, setSearchQuery] = useState('');
  const [density, setDensity] = useState<GridDensity>(4);
  const [sortMode, setSortMode] = useState<SortMode>('archive');
  const [activeWorkSlug, setActiveWorkSlug] = useState<string | null>(null);
  const [originRect, setOriginRect] = useState<CardOriginRect | null>(null);
  const [showBackTop, setShowBackTop] = useState(false);

  // Sync URL hash (#video vs #photo/empty) and browser history state
  useEffect(() => {
    const sync = () => {
      setActiveTab(parseHashMediaTab(window.location.hash));
      const match = window.location.pathname
        .replace(/\/+$/, '')
        .match(/^\/works\/([^/]+)$/);
      setActiveWorkSlug(match ? decodeURIComponent(match[1]) : null);
    };
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowBackTop(window.scrollY > window.innerHeight * 0.75);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelectTab = useCallback((nextTab: MediaTab) => {
    setActiveTab(nextTab);
    const nextHash = formatMediaHash(nextTab);
    const nextUrl = `/works${nextHash}`;
    if (`${window.location.pathname}${window.location.hash}` !== nextUrl) {
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const handleOpenWork = useCallback(
    (work: WorkListItem, rect: CardOriginRect | null) => {
      setOriginRect(rect ?? measureCardRect(work.slug));
      setActiveWorkSlug(work.slug);
      const currentHash = window.location.hash;
      window.history.pushState(
        { workSlug: work.slug },
        '',
        `/works/${encodeURIComponent(work.slug)}${currentHash}`
      );
    },
    []
  );

  const handleCloseWork = useCallback(() => {
    if (activeWorkSlug) {
      // Refresh origin rect right before closing so FLIP retracts cleanly into current card position
      const freshRect = measureCardRect(activeWorkSlug);
      if (freshRect) setOriginRect(freshRect);
    }
    setActiveWorkSlug(null);
    const currentHash = window.location.hash;
    if (window.location.pathname !== '/works') {
      window.history.pushState({}, '', `/works${currentHash}`);
    }
  }, [activeWorkSlug]);

  const displayedWorks = useMemo(() => {
    let base = initialWorks.filter((w) =>
      activeTab === 'video' ? w.isVideo : !w.isVideo
    );

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      base = base.filter((w) => {
        const tagNames = w.tags
          .map((t) => locale.tags[t]?.toLowerCase() ?? t)
          .join(' ');
        return (
          w.displayTitle.toLowerCase().includes(q) ||
          w.title.toLowerCase().includes(q) ||
          w.slug.toLowerCase().includes(q) ||
          w.date.toLowerCase().includes(q) ||
          String(w.no).includes(q) ||
          tagNames.includes(q)
        );
      });
    }

    if (sortMode === 'archive') {
      return base;
    }

    const sorted = [...base];
    if (sortMode === 'latest') {
      sorted.sort((a, b) => {
        const dateCmp = b.date.localeCompare(a.date);
        return dateCmp !== 0 ? dateCmp : b.no - a.no;
      });
    } else if (sortMode === 'prompt') {
      sorted.sort((a, b) => {
        if (a.hasPrompt !== b.hasPrompt) return a.hasPrompt ? -1 : 1;
        const dateCmp = b.date.localeCompare(a.date);
        return dateCmp !== 0 ? dateCmp : b.no - a.no;
      });
    }
    return sorted;
  }, [initialWorks, activeTab, searchQuery, sortMode, locale.tags]);

  const activeWork = useMemo<WorkListItem | null>(() => {
    if (!activeWorkSlug) return null;
    return (
      initialWorks.find(
        (w) => w.slug === activeWorkSlug || w.id === activeWorkSlug
      ) ?? null
    );
  }, [initialWorks, activeWorkSlug]);

  const activeIndexInDisplayed = useMemo(() => {
    if (!activeWorkSlug) return -1;
    return displayedWorks.findIndex((w) => w.slug === activeWorkSlug);
  }, [displayedWorks, activeWorkSlug]);

  const handleStepWork = useCallback(
    (delta: -1 | 1) => {
      if (activeIndexInDisplayed === -1) return;
      const next = displayedWorks[activeIndexInDisplayed + delta];
      if (!next) return;
      const rect = measureCardRect(next.slug);
      if (rect) setOriginRect(rect);
      setActiveWorkSlug(next.slug);
      const currentHash = window.location.hash;
      window.history.replaceState(
        { workSlug: next.slug },
        '',
        `/works/${encodeURIComponent(next.slug)}${currentHash}`
      );
    },
    [activeIndexInDisplayed, displayedWorks]
  );

  useEffect(() => {
    document.title = activeWork
      ? `${activeWork.displayTitle}｜${BRAND_NAME}`
      : locale.siteTitle;
  }, [activeWork, locale.siteTitle]);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a
        href="#works-heading"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <SiteHeader
        showSearch
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onResetFilters={() => {
          handleCloseWork();
          handleSelectTab('photo');
          setSearchQuery('');
          setSortMode('archive');
        }}
      />

      {/* Editorial Masthead + Clean 3-Stat KPI Strip (Photos / Videos / Prompts) */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pb-6 pt-7 sm:px-8 sm:pb-8 sm:pt-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-2">
            <h1
              id="works-heading"
              tabIndex={-1}
              className="font-display text-4xl font-normal tracking-tight text-foreground sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]"
            >
              {locale.mastheadTitle}
            </h1>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {locale.mastheadSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-2.5 lg:w-auto">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => handleSelectTab('photo')}
              className={cn(
                'flex min-w-[92px] cursor-pointer flex-col items-start rounded-md border px-3 py-2 text-left transition-colors sm:min-w-[116px] sm:px-3.5 sm:py-2.5',
                activeTab === 'photo'
                  ? 'border-foreground bg-muted/80 text-foreground'
                  : 'border-border bg-surface/60 text-muted-foreground hover:border-border-strong hover:text-foreground'
              )}
            >
              <span className="font-mono text-lg font-medium leading-none tabular-nums text-foreground sm:text-xl">
                {initialFacets.photo}
              </span>
              <span className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {locale.kpiPhotos}
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => handleSelectTab('video')}
              className={cn(
                'flex min-w-[92px] cursor-pointer flex-col items-start rounded-md border px-3 py-2 text-left transition-colors sm:min-w-[116px] sm:px-3.5 sm:py-2.5',
                activeTab === 'video'
                  ? 'border-foreground bg-muted/80 text-foreground'
                  : 'border-border bg-surface/60 text-muted-foreground hover:border-border-strong hover:text-foreground'
              )}
            >
              <span className="font-mono text-lg font-medium leading-none tabular-nums text-foreground sm:text-xl">
                {initialFacets.video}
              </span>
              <span className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {locale.kpiVideos}
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                handleSelectTab('photo');
                setSortMode('prompt');
              }}
              className={cn(
                'flex min-w-[92px] cursor-pointer flex-col items-start rounded-md border px-3 py-2 text-left transition-colors sm:min-w-[116px] sm:px-3.5 sm:py-2.5',
                activeTab === 'photo' && sortMode === 'prompt'
                  ? 'border-foreground bg-muted/80 text-foreground'
                  : 'border-border bg-surface/60 text-muted-foreground hover:border-border-strong hover:text-foreground'
              )}
            >
              <span className="font-mono text-lg font-medium leading-none tabular-nums text-foreground sm:text-xl">
                {initialFacets.prompt}
              </span>
              <span className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {locale.kpiPrompts}
              </span>
            </motion.button>
          </div>
        </div>

        {/* Mobile-only Search Input (< md) */}
        <search className="relative mt-4 md:hidden">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={locale.searchPlaceholder}
            aria-label={locale.searchAriaLabel}
            className="h-9 w-full pl-9 pr-8 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label={locale.clearSearch}
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </search>
      </section>

      {/* Sticky 2-Tab Photos/Videos + Density + Sort Control Bar */}
      <FilterToolbar
        activeTab={activeTab}
        locale={locale}
        facets={initialFacets}
        density={density}
        sortMode={sortMode}
        onSelectTab={handleSelectTab}
        onSelectDensity={setDensity}
        onSelectSort={setSortMode}
      />

      {/* Main Gallery Grid */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-20 pt-6 sm:px-8 sm:pt-7">
        {displayedWorks.length > 0 ? (
          <section
            key={activeTab}
            aria-label={
              activeTab === 'video' ? locale.tabVideos : locale.tabPhotos
            }
            className={cn('grid transition-all', DENSITY_GRID_CLASS[density])}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {displayedWorks.map((work, idx) => (
                <WorkCard
                  key={work.slug}
                  work={work}
                  index={idx}
                  onOpen={handleOpenWork}
                />
              ))}
            </AnimatePresence>
          </section>
        ) : (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border text-center">
            <p className="text-sm text-muted-foreground">{locale.emptyState}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSearchQuery('')}
            >
              {locale.resetSearch}
            </Button>
          </div>
        )}
      </main>

      <SiteFooter />

      {/* Animated Floating Back-to-Top */}
      <AnimatePresence>
        {showBackTop && (
          <motion.button
            type="button"
            aria-label={locale.backToTop}
            initial={{ opacity: 0, y: 14, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 440, damping: 30 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-6 right-5 z-30 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-border-strong bg-background/90 text-foreground shadow-lg backdrop-blur-md transition-colors hover:bg-primary hover:text-primary-foreground sm:right-8"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Card-Origin FLIP Split-Pane Lightbox */}
      <WorkLightbox
        work={activeWork}
        originRect={originRect}
        hasPrevWork={activeIndexInDisplayed > 0}
        hasNextWork={
          activeIndexInDisplayed >= 0 &&
          activeIndexInDisplayed < displayedWorks.length - 1
        }
        onPrevWork={() => handleStepWork(-1)}
        onNextWork={() => handleStepWork(1)}
        onClose={handleCloseWork}
      />
    </div>
  );
}
