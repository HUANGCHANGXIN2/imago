/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/lib/*、src/components/*、src/components/studio/* 与 src/types/*
 * [OUTPUT]: 导出 GalleryShell 融合首页工作台视图（极简顶栏、居中标题锁排、双模 OmniComposer、实时任务轨、图片/视频/我的作品 3 项切换、均衡瀑布流、做同款与卡片原点 FLIP 灯箱）
 * [POS]: src/components 的 / 与 /works 主路由交互编排器，将灵感画廊、提示词优化与图片/视频异步生成连成闭环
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
import { OmniComposer } from '@/components/studio/omni-composer';
import { ActiveQueueStrip } from '@/components/studio/active-queue-strip';
import {
  MyCreationsGrid,
  generationJobToWorkItem,
} from '@/components/studio/my-creations-grid';
import { BRAND_NAME } from '@/lib/i18n';
import { getStudioLocale } from '@/lib/studio-i18n';
import { cn } from '@/lib/utils';
import type {
  GridDensity,
  SortMode,
  WorkListItem,
  WorkPromptResponse,
  WorksFacets,
} from '@/types/portfolio';
import type {
  AspectRatio,
  GenerationJob,
  GenerationsListResponse,
  ProviderCapabilities,
  StudioDraftSeed,
} from '@/types/studio';

interface GalleryShellProps {
  initialWorks: WorkListItem[];
  initialFacets: WorksFacets;
  initialJobs: GenerationJob[];
  initialCapabilities: ProviderCapabilities;
}

function parseHashMediaTab(hash: string): MediaTab {
  const raw = hash.replace(/^#/, '').trim().toLowerCase();
  if (raw === 'video') return 'video';
  if (raw === 'creations') return 'creations';
  return 'photo';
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

function inferAspectRatio(
  width?: number | null,
  height?: number | null,
  isVideo = false
): AspectRatio {
  if (!width || !height) return isVideo ? '16:9' : '3:4';
  const r = width / height;
  if (isVideo) {
    if (r > 1.2) return '16:9';
    if (r < 0.85) return '9:16';
    return '1:1';
  }
  if (r > 1.35) return '16:9';
  if (r > 0.92) return '1:1';
  if (r > 0.78) return '4:5';
  if (r > 0.65) return '3:4';
  return '9:16';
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
  initialJobs,
  initialCapabilities,
}: GalleryShellProps) {
  const { lang, locale, showToast } = useAppContext();
  const studioLocale = getStudioLocale(lang);

  const [activeTab, setActiveTab] = useState<MediaTab>('photo');
  const [density, setDensity] = useState<GridDensity>(4);
  const [sortMode, setSortMode] = useState<SortMode>('archive');
  const [activeWorkSlug, setActiveWorkSlug] = useState<string | null>(null);
  const [inspectedJob, setInspectedJob] = useState<GenerationJob | null>(null);
  const [originRect, setOriginRect] = useState<CardOriginRect | null>(null);
  const [showBackTop, setShowBackTop] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH_SIZE);
  const [jobs, setJobs] = useState<GenerationJob[]>(initialJobs);
  const [capabilities, setCapabilities] =
    useState<ProviderCapabilities>(initialCapabilities);
  const [draftSeed, setDraftSeed] = useState<StudioDraftSeed | null>(null);

  const loadMoreRef = useRef<HTMLDivElement>(null);

  const hasActiveJobs = useMemo(
    () => jobs.some((j) => j.status === 'queued' || j.status === 'running'),
    [jobs]
  );

  const activeJobCount = useMemo(
    () =>
      jobs.filter((j) => j.status === 'queued' || j.status === 'running')
        .length,
    [jobs]
  );

  // Smart background polling strictly while queued/running jobs exist
  useEffect(() => {
    if (!hasActiveJobs) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch('/api/generations?limit=40', {
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const payload = (await res.json()) as GenerationsListResponse;
        if (!cancelled && Array.isArray(payload.jobs)) {
          setJobs(payload.jobs);
          if (payload.capabilities) {
            setCapabilities(payload.capabilities);
          }
        }
      } catch {
        // transient network error; next interval will retry
      }
    };
    const timer = window.setInterval(poll, 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hasActiveJobs]);

  // Sync URL hash (#video / #creations / #photo) and ?work=<slug> query param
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
    const basePath =
      typeof window !== 'undefined' ? window.location.pathname : '/';
    const nextHash = formatMediaHash(nextTab);
    const nextUrl = `${basePath}${nextHash}`;
    if (
      typeof window !== 'undefined' &&
      `${window.location.pathname}${window.location.hash}` !== nextUrl
    ) {
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const handleOpenWork = useCallback(
    (work: WorkListItem, rect: CardOriginRect | null) => {
      setInspectedJob(null);
      setOriginRect(rect ?? measureCardRect(work.slug));
      setActiveWorkSlug(work.slug);
      const basePath = window.location.pathname;
      const currentHash = window.location.hash;
      const nextUrl = `${basePath}?work=${encodeURIComponent(work.slug)}${currentHash}`;
      window.history.pushState({ workSlug: work.slug }, '', nextUrl);
    },
    []
  );

  const handleCloseLightbox = useCallback(() => {
    if (inspectedJob) {
      setInspectedJob(null);
      return;
    }
    if (activeWorkSlug) {
      const freshRect = measureCardRect(activeWorkSlug);
      if (freshRect) setOriginRect(freshRect);
    }
    setActiveWorkSlug(null);
    const basePath = window.location.pathname;
    const currentHash = window.location.hash;
    const nextUrl = `${basePath}${currentHash}`;
    if (
      `${window.location.pathname}${window.location.search}${window.location.hash}` !==
      nextUrl
    ) {
      window.history.replaceState({}, '', nextUrl);
    }
  }, [activeWorkSlug, inspectedJob]);

  // Remix curated gallery work (fetching real prompt on demand if not already loaded)
  const handleRemixWork = useCallback(
    async (work: WorkListItem, knownPrompt: string | null = null) => {
      let promptText = knownPrompt?.trim() || '';
      if (!promptText && work.hasPrompt) {
        try {
          const res = await fetch(
            `/api/works/${encodeURIComponent(work.slug)}/prompt`
          );
          if (res.ok) {
            const data = (await res.json()) as WorkPromptResponse;
            promptText =
              data.promptZh?.trim() ||
              data.promptEn?.trim() ||
              data.prompt?.trim() ||
              '';
          }
        } catch {
          // fallback to display title
        }
      }
      if (!promptText) {
        promptText = work.displayTitle;
      }

      handleCloseLightbox();
      setDraftSeed({
        nonce: Date.now(),
        mediaType: work.isVideo ? 'video' : 'image',
        prompt: promptText,
        aspectRatio: inferAspectRatio(
          work.coverWidth,
          work.coverHeight,
          work.isVideo
        ),
        referenceUrls: !work.isVideo && work.coverUrl ? [work.coverUrl] : [],
        firstFrameUrl: work.isVideo ? work.coverUrl || null : null,
        sourceWorkSlug: work.slug,
      });
      showToast(studioLocale.toastRemixed);
    },
    [handleCloseLightbox, showToast, studioLocale.toastRemixed]
  );

  // Send any image (gallery or generated) directly to Video Mode First Frame
  const handleUseAsFirstFrame = useCallback(
    (imageUrl: string, promptText: string | null = null, parentJobId: string | null = null) => {
      handleCloseLightbox();
      setDraftSeed({
        nonce: Date.now(),
        mediaType: 'video',
        prompt: promptText?.trim() || '',
        aspectRatio: '16:9',
        firstFrameUrl: imageUrl,
        lastFrameUrl: null,
        parentJobId,
      });
      showToast(studioLocale.toastFirstFrameSet);
    },
    [handleCloseLightbox, showToast, studioLocale.toastFirstFrameSet]
  );

  const handleReuseJob = useCallback(
    (job: GenerationJob) => {
      handleCloseLightbox();
      setDraftSeed({
        nonce: Date.now(),
        mediaType: job.mediaType,
        prompt: job.promptRaw,
        aspectRatio: job.params.aspectRatio,
        referenceUrls: job.params.referenceUrls ?? [],
        firstFrameUrl: job.params.firstFrameUrl ?? null,
        lastFrameUrl: job.params.lastFrameUrl ?? null,
        sourceWorkSlug: job.params.sourceWorkSlug ?? null,
        parentJobId: job.id,
      });
      showToast(studioLocale.toastRemixed);
    },
    [handleCloseLightbox, showToast, studioLocale.toastRemixed]
  );

  const handleSendJobToVideo = useCallback(
    (job: GenerationJob) => {
      const firstImage = job.outputAssets[0]?.url;
      if (!firstImage) return;
      handleUseAsFirstFrame(firstImage, job.promptRaw, job.id);
    },
    [handleUseAsFirstFrame]
  );

  const handleDeleteJob = useCallback(
    async (jobId: string) => {
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      if (inspectedJob?.id === jobId) {
        setInspectedJob(null);
      }
      try {
        await fetch(`/api/generations/${encodeURIComponent(jobId)}`, {
          method: 'DELETE',
        });
        showToast(studioLocale.toastJobDeleted);
      } catch {
        // ignore network error
      }
    },
    [inspectedJob?.id, showToast, studioLocale.toastJobDeleted]
  );

  const displayedWorks = useMemo(() => {
    if (activeTab === 'creations') return [];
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
    if (inspectedJob) {
      return generationJobToWorkItem(inspectedJob);
    }
    if (!activeWorkSlug) return null;
    return (
      initialWorks.find(
        (w) => w.slug === activeWorkSlug || w.id === activeWorkSlug
      ) ?? null
    );
  }, [inspectedJob, initialWorks, activeWorkSlug]);

  const activeInlinePrompt = useMemo(() => {
    if (!inspectedJob) return null;
    return {
      promptZh: inspectedJob.promptRaw,
      promptEn: inspectedJob.promptOptimized || inspectedJob.promptRaw,
    };
  }, [inspectedJob]);

  const activeIndexInDisplayed = useMemo(() => {
    if (inspectedJob || !activeWorkSlug) return -1;
    return displayedWorks.findIndex((w) => w.slug === activeWorkSlug);
  }, [inspectedJob, displayedWorks, activeWorkSlug]);

  const handleStepWork = useCallback(
    (delta: -1 | 1) => {
      if (activeIndexInDisplayed === -1) return;
      const next = displayedWorks[activeIndexInDisplayed + delta];
      if (!next) return;
      const rect = measureCardRect(next.slug);
      if (rect) setOriginRect(rect);
      setActiveWorkSlug(next.slug);
      const basePath = window.location.pathname;
      const currentHash = window.location.hash;
      window.history.replaceState(
        { workSlug: next.slug },
        '',
        `${basePath}?work=${encodeURIComponent(next.slug)}${currentHash}`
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
        activeJobCount={activeJobCount}
        onJumpToQueue={() => {
          document
            .getElementById('studio-active-queue')
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
        onResetFilters={() => {
          handleCloseLightbox();
          handleSelectTab('photo');
          setSortMode('archive');
        }}
      />

      {/* Compact Centered Editorial Masthead */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pt-5 text-center sm:px-8 sm:pt-7">
        <div className="mx-auto max-w-2xl space-y-1.5">
          <h1
            id="works-heading"
            tabIndex={-1}
            className="font-display text-3xl font-normal tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]"
          >
            {locale.mastheadTitle}
          </h1>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {locale.mastheadSubtitle}
          </p>
        </div>
      </section>

      {/* Dual-Mode Omni Creation Composer (Image + Video + Inline Prompt Optimizer) */}
      <OmniComposer
        draftSeed={draftSeed}
        capabilities={capabilities}
        onJobCreated={(newJob) => {
          setJobs((prev) => [newJob, ...prev]);
        }}
      />

      {/* Live Async Generation Queue Strip */}
      <ActiveQueueStrip
        jobs={jobs}
        onInspectJob={(job) => {
          setOriginRect(null);
          setInspectedJob(job);
        }}
        onReuseJob={handleReuseJob}
        onSendToVideo={handleSendJobToVideo}
        onDeleteJob={(id) => void handleDeleteJob(id)}
        onOpenMyCreations={() => handleSelectTab('creations')}
      />

      {/* 3-Tab Photos / Videos / My Creations + Density + Sort Control Bar */}
      <div className="pt-4 sm:pt-5">
        <FilterToolbar
          activeTab={activeTab}
          locale={locale}
          facets={initialFacets}
          creationsCount={jobs.length}
          creationsLabel={studioLocale.tabCreations}
          density={density}
          sortMode={sortMode}
          onSelectTab={handleSelectTab}
          onSelectDensity={setDensity}
          onSelectSort={setSortMode}
        />
      </div>

      {/* Main Content: Curated Waterfall Gallery OR My Creations Grid */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-24 pt-5 sm:px-8 sm:pt-6">
        {activeTab === 'creations' ? (
          <MyCreationsGrid
            jobs={jobs}
            onInspectJob={(job) => {
              setOriginRect(null);
              setInspectedJob(job);
            }}
            onReuseJob={handleReuseJob}
            onSendToVideo={handleSendJobToVideo}
            onDeleteJob={(id) => void handleDeleteJob(id)}
          />
        ) : (
          <>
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
                      onRemix={(w) => void handleRemixWork(w)}
                      remixLabel={studioLocale.actionRemix}
                    />
                  ))}
                </div>
              ))}
            </section>
            {hasMoreToRender && (
              <div
                ref={loadMoreRef}
                aria-hidden="true"
                className="h-16 w-full"
              />
            )}
          </>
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

      {/* Card-Origin FLIP Split-Pane Lightbox (shared by Curated Works & My Creations) */}
      <WorkLightbox
        work={activeWork}
        originRect={originRect}
        inlinePrompt={activeInlinePrompt}
        hasPrevWork={!inspectedJob && activeIndexInDisplayed > 0}
        hasNextWork={
          !inspectedJob &&
          activeIndexInDisplayed >= 0 &&
          activeIndexInDisplayed < displayedWorks.length - 1
        }
        onPrevWork={() => handleStepWork(-1)}
        onNextWork={() => handleStepWork(1)}
        onRemixWork={(w, promptText) => {
          if (inspectedJob) {
            handleReuseJob(inspectedJob);
          } else {
            void handleRemixWork(w, promptText);
          }
        }}
        onUseAsFirstFrame={(imgUrl, promptText) =>
          handleUseAsFirstFrame(imgUrl, promptText, inspectedJob?.id ?? null)
        }
        onClose={handleCloseLightbox}
      />
    </div>
  );
}
