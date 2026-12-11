/**
 * [INPUT]: 依赖 react、next/link、motion/react、lucide-react、src/lib/i18n.ts、src/components/frame-logo.tsx、src/components/providers.tsx 与 src/components/ui/*
 * [OUTPUT]: 导出 SiteHeader 56px 极简黑白命令栏顶栏（左侧 FRAME 几何标志、右侧 ⌘K 搜索栏与四语种/明暗主题切换，无底边硬线改用柔和阴影）
 * [POS]: src/components 的全局顶部导航壳，复用于 /works 与 /works/[slug] 页面
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Moon, Search, Sun, X } from 'lucide-react';
import { FrameLogo } from '@/components/frame-logo';
import { useAppContext } from '@/components/providers';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  BRAND_NAME,
  LANG_LABELS,
  LANG_SHORT_LABELS,
  SUPPORTED_LANGS,
} from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface SiteHeaderProps {
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  showSearch?: boolean;
  onResetFilters?: () => void;
}

export function SiteHeader({
  searchQuery = '',
  onSearchChange,
  showSearch = false,
  onResetFilters,
}: SiteHeaderProps) {
  const { theme, lang, locale, toggleTheme, setLang } = useAppContext();
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Global Cmd+K / Ctrl+K and `/` keyboard shortcuts to focus command search
  useEffect(() => {
    if (!showSearch || !onSearchChange) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === '/' && !isEditing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // Ignore if a modal dialog is open
        if (document.querySelector('[role="dialog"]')) return;
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSearch, onSearchChange]);

  return (
    <header className="sticky top-0 z-40 h-14 w-full bg-background/85 shadow-[0_2px_14px_-4px_rgba(0,0,0,0.06)] backdrop-blur-md dark:shadow-[0_4px_20px_-4px_rgba(0,0,0,0.55)]">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-8">
        {/* Left: Geometric Brand Mark + FRAME Wordmark */}
        <Link
          href="/works"
          aria-label={BRAND_NAME}
          onClick={() => onResetFilters?.()}
          className="group inline-flex shrink-0 items-center gap-2.5 text-foreground"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-surface text-foreground transition-colors group-hover:border-foreground">
            <FrameLogo className="h-4 w-4" />
          </span>
          <span className="font-mono text-sm font-semibold tracking-[0.22em]">
            {BRAND_NAME}
          </span>
        </Link>

        {/* Right: Search Bar + 4-Language Switcher + Dark/Light Theme Toggle */}
        <div className="flex items-center gap-2">
          {showSearch && onSearchChange && (
            <search className="relative hidden w-60 md:block lg:w-72">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    if (searchQuery) {
                      onSearchChange('');
                    } else {
                      searchInputRef.current?.blur();
                    }
                  }
                }}
                placeholder={locale.searchPlaceholder}
                aria-label={locale.searchAriaLabel}
                className="h-8 w-full rounded-md border-border bg-surface/80 pl-8 pr-12 text-xs shadow-none focus-visible:bg-background"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label={locale.clearSearch}
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground"
                >
                  ⌘K
                </kbd>
              )}
            </search>
          )}

          <nav
            className="flex shrink-0 items-center gap-2"
            aria-label="Workspace controls"
          >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1 rounded-md px-2.5 font-mono text-[11px]"
                aria-label={`${locale.langLabel}: ${LANG_LABELS[lang]}`}
              >
                <span>{LANG_SHORT_LABELS[lang]}</span>
                <ChevronDown className="h-3 w-3 opacity-60" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {SUPPORTED_LANGS.map((code) => (
                <DropdownMenuItem
                  key={code}
                  onSelect={() => setLang(code)}
                  className={cn(
                    lang === code && 'bg-muted/70 font-medium text-foreground'
                  )}
                >
                  <span>{LANG_LABELS[code]}</span>
                  {lang === code && (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                onClick={toggleTheme}
                className="h-8 w-8 rounded-md"
                aria-label={
                  theme === 'dark' ? locale.themeToLight : locale.themeToDark
                }
              >
                <AnimatePresence mode="wait" initial={false}>
                  {theme === 'dark' ? (
                    <motion.span
                      key="moon"
                      initial={{ rotate: -65, scale: 0.65, opacity: 0 }}
                      animate={{ rotate: 0, scale: 1, opacity: 1 }}
                      exit={{ rotate: 65, scale: 0.65, opacity: 0 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className="inline-flex items-center justify-center"
                    >
                      <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="sun"
                      initial={{ rotate: 65, scale: 0.65, opacity: 0 }}
                      animate={{ rotate: 0, scale: 1, opacity: 1 }}
                      exit={{ rotate: -65, scale: 0.65, opacity: 0 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className="inline-flex items-center justify-center"
                    >
                      <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {theme === 'dark' ? locale.themeToLight : locale.themeToDark}
            </TooltipContent>
          </Tooltip>
          </nav>
        </div>
      </div>
    </header>
  );
}
