/**
 * [INPUT]: 依赖 react、next/link、motion/react、lucide-react、src/lib/i18n.ts、src/components/frame-logo.tsx、src/components/providers.tsx 与 src/components/ui/*
 * [OUTPUT]: 导出 SiteHeader 56px 极简黑白顶栏（左侧 FRAME 几何标志、右侧四语种与明暗主题切换，柔和阴影承托）
 * [POS]: src/components 的全局顶部导航壳，复用于 /works 与 /works/[slug] 页面
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Moon, Sun } from 'lucide-react';
import { FrameLogo } from '@/components/frame-logo';
import { useAppContext } from '@/components/providers';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  onResetFilters?: () => void;
}

export function SiteHeader({ onResetFilters }: SiteHeaderProps) {
  const { theme, lang, locale, toggleTheme, setLang } = useAppContext();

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

        {/* Right: 4-Language Switcher + Dark/Light Theme Toggle */}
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
    </header>
  );
}
