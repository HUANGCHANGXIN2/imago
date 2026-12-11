/**
 * [INPUT]: 依赖 react、motion/react、src/lib/i18n.ts、src/components/ui/tooltip.tsx、src/components/ui/toast.tsx 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 AppProviders 与 useAppContext（统一管理跟随系统的 imago-theme、imago-lang、reducedMotion 与全局 Toast）
 * [POS]: src/components 的全局客户端上下文根壳，被 src/app/layout.tsx 包裹全站页面
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { MotionConfig } from 'motion/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ToastFloating } from '@/components/ui/toast';
import { getLocale, LANG_HTML_MAP, type ImagoLocale } from '@/lib/i18n';
import type { LangCode, ThemeMode } from '@/types/portfolio';

const THEME_KEY = 'imago-theme';
const LANG_KEY = 'imago-lang';
const LEGACY_THEME_KEY = 'frame-theme';
const LEGACY_LANG_KEY = 'frame-lang';

interface AppContextValue {
  theme: ThemeMode;
  lang: LangCode;
  locale: ImagoLocale;
  toggleTheme: () => void;
  setLang: (lang: LangCode) => void;
  showToast: (message: string) => void;
  copyText: (text: string, feedbackMessage: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [lang, setLangState] = useState<LangCode>('zh');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    const mql =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    const applyTheme = (mode: ThemeMode) => {
      setTheme(mode);
      document.documentElement.classList.toggle('dark', mode === 'dark');
    };

    try {
      let savedTheme = window.localStorage.getItem(THEME_KEY);
      if (!savedTheme) {
        const legacyTheme = window.localStorage.getItem(LEGACY_THEME_KEY);
        if (legacyTheme === 'light' || legacyTheme === 'dark') {
          savedTheme = legacyTheme;
          window.localStorage.setItem(THEME_KEY, legacyTheme);
          window.localStorage.removeItem(LEGACY_THEME_KEY);
        }
      }
      if (savedTheme === 'light' || savedTheme === 'dark') {
        applyTheme(savedTheme);
      } else {
        applyTheme(mql?.matches ? 'dark' : 'light');
      }

      let savedLang = window.localStorage.getItem(LANG_KEY);
      if (!savedLang) {
        const legacyLang = window.localStorage.getItem(LEGACY_LANG_KEY);
        if (
          legacyLang === 'zh' ||
          legacyLang === 'en' ||
          legacyLang === 'ja' ||
          legacyLang === 'ko'
        ) {
          savedLang = legacyLang;
          window.localStorage.setItem(LANG_KEY, legacyLang);
          window.localStorage.removeItem(LEGACY_LANG_KEY);
        }
      }
      if (
        savedLang === 'zh' ||
        savedLang === 'en' ||
        savedLang === 'ja' ||
        savedLang === 'ko'
      ) {
        setLangState(savedLang);
        document.documentElement.lang = LANG_HTML_MAP[savedLang];
      }
    } catch {
      applyTheme(mql?.matches ? 'dark' : 'light');
    }

    if (!mql) return;
    const onSystemThemeChange = (e: MediaQueryListEvent) => {
      try {
        const saved = window.localStorage.getItem(THEME_KEY);
        if (saved === 'light' || saved === 'dark') return;
      } catch {
        // ignore
      }
      applyTheme(e.matches ? 'dark' : 'light');
    };
    mql.addEventListener('change', onSystemThemeChange);
    return () => mql.removeEventListener('change', onSystemThemeChange);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        const systemMode: ThemeMode = window.matchMedia?.(
          '(prefers-color-scheme: dark)'
        ).matches
          ? 'dark'
          : 'light';
        if (next === systemMode) {
          window.localStorage.removeItem(THEME_KEY);
        } else {
          window.localStorage.setItem(THEME_KEY, next);
        }
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setLang = useCallback((next: LangCode) => {
    setLangState(next);
    document.documentElement.lang = LANG_HTML_MAP[next];
    try {
      window.localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current);
    }
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 1800);
  }, []);

  const copyText = useCallback(
    async (text: string, feedbackMessage: string) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(feedbackMessage);
    },
    [showToast]
  );

  const locale = useMemo(() => getLocale(lang), [lang]);

  const value = useMemo<AppContextValue>(
    () => ({
      theme,
      lang,
      locale,
      toggleTheme,
      setLang,
      showToast,
      copyText,
    }),
    [theme, lang, locale, toggleTheme, setLang, showToast, copyText]
  );

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={180}>
        <AppContext.Provider value={value}>
          {children}
          <ToastFloating message={toast} />
        </AppContext.Provider>
      </TooltipProvider>
    </MotionConfig>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProviders');
  }
  return ctx;
}
