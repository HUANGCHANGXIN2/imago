/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/lib/i18n.ts、src/components/* 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 GalleryShell 主画廊工作室视图（极简顶栏、编辑部 Masthead、图片/视频 2 项切换、最短列均衡瀑布流、3/4/5 列密度与排序、卡片原点 FLIP 灯箱）
 * [POS]: src/components 的 /works 主路由交互控制器，承接 SSR 首屏作品数据并提供零刷新切换体验
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp } from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { SiteHeader } from '@/components/site-header';
import {
  FilterToolbar,
  formatMediaHash,
  type MediaTab,
} from '@/components/filter-toolbar';
import {
  WorkCard,
  getClampedAspectRatio,
  type CardOriginRect,
} from '@/components/work-card';
import { WorkLightbox } from '@/components/work-lightbox';
import { SiteFooter } from '@/components/site-footer';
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

const INITIAL_BATCH_SIZE = 32;
const BATCH_INCREMENT = 32;

const DENSITY_GAP_CLASS: Record<GridDensity, string> = {
  3: 'gap-3 sm:gap-5',
  4: 'gap-3 sm:gap-4',
  5: 'gap-3 sm:gap-3.5',
};

function useResponsiveColumnCount(desktopDensity: GridDensity): number {
  const [cols, setCols] = useState<number>(desktopDensity);

  useEffect(() => {
    const compute = () => {
      const w = window.innerWidth;
      if (w < 768) return 2;
      if (w < 1024) return 3;
      return desktopDensity;
    };
    const update = () => setCols(compute());
    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, [desktopDensity]);

  return cols;
}

export function GalleryShell({
  initialWorks,
  initialFacets,
}: GalleryShellProps) {
  const { locale } = useAppContext();
  const [activeTab, setActiveTab] = useState<MediaTab>('photo');
  const [density, setDensity] = useState<GridDensity>(4);
  const [sortMode, setSortMode] = useState<SortMode>('archive');
  const [activeWorkSlug, setActiveWorkSlug] = useState<string | null>(null);
  const [originRect, setOriginRect] = useState<CardOriginRect | null>(null);
  const [showBackTop, setShowBackTop] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH_SIZE);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Sync URL hash (#video vs #photo/empty) and ?work=<slug> query param without leaving /works route
  useEffect(() => {
    const sync = () => {
      setActiveTab(parseHashMediaTab(window.location.hash));
      const params = new URLSearchParams(window.location.search);
      const slugFromQuery = params.get('work')?.trim() || null;
      setActiveWorkSlug(slugFromQuery);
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
      const nextUrl = `/works?work=${encodeURIComponent(work.slug)}${currentHash}`;
      window.history.pushState({ workSlug: work.slug }, '', nextUrl);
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
    const nextUrl = `/works${currentHash}`;
    if (
      `${window.location.pathname}${window.location.search}${window.location.hash}` !==
      nextUrl
    ) {
      window.history.replaceState({}, '', nextUrl);
    }
  }, [activeWorkSlug]);

  const displayedWorks = useMemo(() => {
    const base = initialWorks.filter((w) =>
      activeTab === 'video' ? w.isVideo : !w.isVideo
    );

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
        const aOriginal = a.promptSource === 'original' ? 1 : 0;
        const bOriginal = b.promptSource === 'original' ? 1 : 0;
        if (aOriginal !== bOriginal) return bOriginal - aOriginal;
        const dateCmp = b.date.localeCompare(a.date);
        return dateCmp !== 0 ? dateCmp : b.no - a.no;
      });
    }
    return sorted;
  }, [initialWorks, activeTab, sortMode]);

  // Reset progressive batch window when switching tab or sort
  useEffect(() => {
    setVisibleCount(INITIAL_BATCH_SIZE);
  }, [activeTab, sortMode]);

  const hasMoreToRender = visibleCount < displayedWorks.length;

  useEffect(() => {
    if (!hasMoreToRender) return;
    const sentinel = loadMoreRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) =>
            Math.min(prev + BATCH_INCREMENT, displayedWorks.length)
          );
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreToRender, displayedWorks.length]);

  const visibleWorks = useMemo(
    () => displayedWorks.slice(0, visibleCount),
    [displayedWorks, visibleCount]
  );

  const columnCount = useResponsiveColumnCount(density);

  // Shortest-column balanced masonry distribution (left-to-right reading order, zero scroll reshuffle)
  const masonryColumns = useMemo(() => {
    const cols: Array<Array<{ work: WorkListItem; index: number }>> =
      Array.from({ length: columnCount }, () => []);
    const heights = new Array<number>(columnCount).fill(0);

    visibleWorks.forEach((work, index) => {
      let shortestIdx = 0;
      for (let i = 1; i < columnCount; i++) {
        if (heights[i] < heights[shortestIdx]) {
          shortestIdx = i;
        }
      }
      cols[shortestIdx].push({ work, index });
      const aspect = getClampedAspectRatio(work.coverWidth, work.coverHeight);
      heights[shortestIdx] += 1 / aspect + 0.06;
    });

    return cols;
  }, [visibleWorks, columnCount]);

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
        `/works?work=${encodeURIComponent(next.slug)}${currentHash}`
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
        onResetFilters={() => {
          handleCloseWork();
          handleSelectTab('photo');
          setSortMode('archive');
        }}
      />

      {/* Minimalist Editorial Masthead */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pb-3 pt-7 sm:px-8 sm:pb-4 sm:pt-9">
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

      {/* Main Masonry Waterfall Gallery */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-20 pt-6 sm:px-8 sm:pt-7">
        <section
          key={`${activeTab}-${columnCount}`}
          aria-label={
            activeTab === 'video' ? locale.tabVideos : locale.tabPhotos
          }
          className={cn('flex items-start', DENSITY_GAP_CLASS[density])}
        >
          {masonryColumns.map((colItems, colIdx) => (
            <div
              key={`col-${colIdx}`}
              className={cn(
                'flex min-w-0 flex-1 flex-col',
                DENSITY_GAP_CLASS[density]
              )}
            >
              {colItems.map(({ work, index }) => (
                <WorkCard
                  key={work.slug}
                  work={work}
                  index={index}
                  onOpen={handleOpenWork}
                />
              ))}
            </div>
          ))}
        </section>
        {hasMoreToRender && (
          <div ref={loadMoreRef} aria-hidden="true" className="h-16 w-full" />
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
