/**
 * [INPUT]: 依赖 react、src/data/loader.ts、src/hooks/usePortfolioState.ts 与 src/components/*
 * [OUTPUT]: 导出根组件 App，编排数据加载、主题、四语种、筛选规则、画廊网格、原生灯箱与邮箱提示 Toast
 * [POS]: src/ 的顶层应用容器，衔接数据层与全部视觉组件
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TAG_ORDER,
  loadPortfolioBundle,
  resolveLocalAssetUrl,
} from '@/data/loader';
import {
  useGalleryNavigation,
  useLang,
  useScrollHeader,
  useTheme,
} from '@/hooks/usePortfolioState';
import type { PortfolioBundle, WorkItem } from '@/types/portfolio';
import { SiteHeader } from '@/components/SiteHeader';
import { FilterBar } from '@/components/FilterBar';
import { WorkCard } from '@/components/WorkCard';
import { WorkLightbox } from '@/components/WorkLightbox';
import { SiteFooter } from '@/components/SiteFooter';

export function App() {
  const [bundle, setBundle] = useState<PortfolioBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const { theme, toggleTheme } = useTheme('dark');
  const { lang, setLang } = useLang('zh');
  const { isSolid, isHidden, showBackTop } = useScrollHeader();

  useEffect(() => {
    let cancelled = false;
    loadPortfolioBundle()
      .then((data) => {
        if (!cancelled) setBundle(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load portfolio');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tagOrder = useMemo(() => {
    const raw =
      bundle?.site.tagOrder ??
      bundle?.worksPayload.tagOrder ??
      [...DEFAULT_TAG_ORDER];
    return raw.length > 0 ? raw : [...DEFAULT_TAG_ORDER];
  }, [bundle]);

  const { activeFilter, activeSlug, setFilter, openWorkSlug, closeWorkSlug } =
    useGalleryNavigation(tagOrder);

  const locale = useMemo(() => {
    if (!bundle) return null;
    return bundle.site.locales[lang] ?? bundle.site.locales.zh;
  }, [bundle, lang]);

  const activeWork = useMemo<WorkItem | null>(() => {
    if (!bundle || !activeSlug) return null;
    return (
      bundle.worksPayload.works.find(
        (w) => w.slug === activeSlug || w.id === activeSlug
      ) ?? null
    );
  }, [bundle, activeSlug]);

  // Sync <title> and local favicon links
  useEffect(() => {
    if (!bundle || !locale) return;
    const siteName = bundle.site.siteName || 'Alex · Selin';
    document.title = activeWork
      ? `${activeWork.displayTitle || activeWork.title}｜${siteName}`
      : `${locale.works_h}｜${siteName}`;

    const iconHref = resolveLocalAssetUrl(
      bundle.site.assets?.icon32 || bundle.site.assets?.favicon
    );
    if (iconHref) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      if (link.getAttribute('href') !== iconHref) {
        link.href = iconHref;
      }
    }
  }, [bundle, locale, activeWork]);

  const showToast = useCallback((message: string) => {
    setToastText(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
      toastTimerRef.current = null;
    }, 1800);
  }, []);

  const handleCopyEmail = useCallback(async () => {
    const email = bundle?.site.social?.email;
    if (!email || !locale) return;
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = email;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast(locale.email_copied || 'Copied');
  }, [bundle, locale, showToast]);

  // Live filter semantics: non-video filters exclude isVideo === true; video filter shows only isVideo === true
  const filteredWorks = useMemo<WorkItem[]>(() => {
    const works = bundle?.worksPayload.works ?? [];
    if (activeFilter === 'video') {
      return works.filter((w) => w.isVideo === true);
    }
    const photoWorks = works.filter((w) => !w.isVideo);
    if (activeFilter === 'all') return photoWorks;
    if (activeFilter === 'prompt') {
      return photoWorks.filter((w) => w.hasPrompt);
    }
    return photoWorks.filter(
      (w) => Array.isArray(w.tags) && w.tags.includes(activeFilter)
    );
  }, [bundle, activeFilter]);

  if (error) {
    return (
      <main className="sl-status-shell">
        <div>
          <h1 className="sl-works__h">全部作品</h1>
          <p role="alert">{error}</p>
        </div>
      </main>
    );
  }

  if (!bundle || !locale) {
    return (
      <main className="sl-status-shell" aria-busy="true">
        <p className="visually-hidden">Loading works…</p>
      </main>
    );
  }

  return (
    <>
      <a href="#works-heading" className="sl-skip-link visually-hidden">
        Skip to content
      </a>

      <SiteHeader
        site={bundle.site}
        lang={lang}
        theme={theme}
        locale={locale}
        isSolid={isSolid}
        isHidden={isHidden}
        onSelectLang={setLang}
        onToggleTheme={toggleTheme}
        onResetHome={() => {
          closeWorkSlug();
          setFilter('all');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onCopyEmail={handleCopyEmail}
      />

      <main className="sl-main">
        <section className="sl-page-head">
          <a
            href="/works/"
            className="sl-back"
            onClick={(e) => {
              e.preventDefault();
              closeWorkSlug();
              setFilter('all');
            }}
          >
            {locale.back_home}
          </a>
          <h1 id="works-heading" className="sl-works__h" tabIndex={-1}>
            {locale.works_h}
          </h1>
          <p className="sl-works__p">{locale.works_page_p}</p>
        </section>

        <FilterBar
          activeFilter={activeFilter}
          tagOrder={tagOrder}
          locale={locale}
          onSelectFilter={setFilter}
        />

        {filteredWorks.length > 0 ? (
          <section className="sl-wgrid" aria-label={locale.works_h}>
            {filteredWorks.map((work, idx) => (
              <WorkCard
                key={work.id || work.slug}
                work={work}
                index={idx}
                onOpen={(item) => openWorkSlug(item.slug)}
              />
            ))}
          </section>
        ) : (
          <p className="sl-empty">{locale.empty}</p>
        )}
      </main>

      <SiteFooter
        site={bundle.site}
        locale={locale}
        onCopyEmail={handleCopyEmail}
      />

      {showBackTop && (
        <button
          type="button"
          className="sl-backtop"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          {locale.top_short || locale.top}
        </button>
      )}

      {toastText && (
        <div className="sl-toast" role="status" aria-live="polite">
          {toastText}
        </div>
      )}

      <WorkLightbox
        work={activeWork}
        site={bundle.site}
        locale={locale}
        onClose={closeWorkSlug}
        onSelectTag={(tag) => setFilter(tag)}
      />
    </>
  );
}
