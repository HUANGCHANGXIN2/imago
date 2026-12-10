/**
 * [INPUT]: 依赖 react 的 useCallback、useEffect、useState 与 src/types/portfolio.ts 的 ThemeMode、LangCode
 * [OUTPUT]: 导出 useTheme、useLang、useGalleryNavigation 与 useScrollHeader hooks
 * [POS]: src/hooks 的状态与路由层，同步主题、四语种、#tag=xxx/#prompt/#video hash 筛选、/works/:slug 与滚动顶栏状态
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LangCode, ThemeMode } from '@/types/portfolio';

const THEME_STORAGE_KEY = 'selin-theme';
const LANG_STORAGE_KEY = 'selin-lang';

const HTML_LANG_MAP: Record<LangCode, string> = {
  zh: 'zh-CN',
  en: 'en',
  ja: 'ja',
  ko: 'ko',
};

export function useTheme(defaultTheme: ThemeMode = 'dark') {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'paper') return saved;
    } catch {
      // ignore storage errors
    }
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'paper') return attr;
    return defaultTheme;
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('paper', theme === 'paper');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'paper' : 'dark'));
  }, []);

  return { theme, setTheme, toggleTheme };
}

export function useLang(defaultLang: LangCode = 'zh') {
  const [lang, setLang] = useState<LangCode>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'zh' || saved === 'en' || saved === 'ja' || saved === 'ko') {
        return saved;
      }
    } catch {
      // ignore
    }
    return defaultLang;
  });

  useEffect(() => {
    document.documentElement.lang = HTML_LANG_MAP[lang];
    document.documentElement.setAttribute('data-lang', lang);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  return { lang, setLang };
}

function readSlugFromPath(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '');
  const match = clean.match(/^\/works\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function formatFilterHash(filterKey: string): string {
  if (!filterKey || filterKey === 'all') return '';
  if (filterKey === 'prompt' || filterKey === 'video') return `#${filterKey}`;
  return `#tag=${encodeURIComponent(filterKey)}`;
}

function readFilterFromHash(hash: string, validTags: Set<string>): string {
  const raw = hash.replace(/^#/, '').trim();
  if (!raw || raw === 'all') return 'all';
  if (raw === 'prompt' || raw === 'video') return raw;
  if (raw.startsWith('tag=')) {
    const tag = decodeURIComponent(raw.slice(4)).toLowerCase();
    return validTags.has(tag) ? tag : 'all';
  }
  const lower = decodeURIComponent(raw).toLowerCase();
  return validTags.has(lower) ? lower : 'all';
}

export function useGalleryNavigation(tagOrder: string[]) {
  const tagKey = tagOrder.join(',');

  const [activeFilter, setActiveFilterState] = useState<string>(() =>
    readFilterFromHash(window.location.hash, new Set(tagOrder))
  );
  const [activeSlug, setActiveSlugState] = useState<string | null>(() =>
    readSlugFromPath(window.location.pathname)
  );

  useEffect(() => {
    const allowedTags = new Set(tagKey.split(',').filter(Boolean));
    const syncFromLocation = () => {
      setActiveFilterState(readFilterFromHash(window.location.hash, allowedTags));
      setActiveSlugState(readSlugFromPath(window.location.pathname));
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, [tagKey]);

  const setFilter = useCallback((nextFilter: string) => {
    const normalized = nextFilter || 'all';
    setActiveFilterState(normalized);
    const nextHash = formatFilterHash(normalized);
    const nextUrl = `/works/${nextHash}`;
    if (`${window.location.pathname}${window.location.hash}` !== nextUrl) {
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const openWorkSlug = useCallback((slug: string) => {
    setActiveSlugState(slug);
    const currentHash = window.location.hash;
    const targetPath = `/works/${encodeURIComponent(slug)}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ workSlug: slug }, '', `${targetPath}${currentHash}`);
    }
  }, []);

  const closeWorkSlug = useCallback(() => {
    setActiveSlugState(null);
    const currentHash = window.location.hash;
    const targetUrl = `/works/${currentHash}`;
    if (window.location.pathname !== '/works/' && window.location.pathname !== '/works') {
      window.history.pushState({}, '', targetUrl);
    }
  }, []);

  return {
    activeFilter,
    activeSlug,
    setFilter,
    openWorkSlug,
    closeWorkSlug,
  };
}

export function useScrollHeader() {
  const [isSolid, setIsSolid] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [showBackTop, setShowBackTop] = useState(false);
  const lastYRef = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const prev = lastYRef.current;
      setIsSolid(y > 24);
      setShowBackTop(y > window.innerHeight * 0.8);

      if (y > 240 && y > prev + 6) {
        setIsHidden(true);
      } else if (y < prev - 4 || y <= 240) {
        setIsHidden(false);
      }
      lastYRef.current = y;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return { isSolid, isHidden, showBackTop };
}
