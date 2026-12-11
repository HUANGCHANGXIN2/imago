/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/lib/i18n.ts、src/components/ui/* 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 FilterToolbar 粘性控制栏（极简 2 项 图片/视频 分段切换 + 桌面 3/4/5 列密度切换 + 排序菜单，无冗余顶线且仅在吸顶滚动时浮现微弱底线）与 MediaTab 类型
 * [POS]: src/components 的主画廊控制条，同步 #video / #photo URL hash
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpDown,
  Check,
  Film,
  Grid2x2,
  Grid3x3,
  Image as ImageIcon,
  LayoutGrid,
} from 'lucide-react';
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
import type { FrameLocale } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { GridDensity, SortMode, WorksFacets } from '@/types/portfolio';

export type MediaTab = 'photo' | 'video';

export function formatMediaHash(tab: MediaTab): string {
  return tab === 'video' ? '#video' : '';
}

interface FilterToolbarProps {
  activeTab: MediaTab;
  locale: FrameLocale;
  facets: WorksFacets;
  density: GridDensity;
  sortMode: SortMode;
  onSelectTab: (tab: MediaTab) => void;
  onSelectDensity: (density: GridDensity) => void;
  onSelectSort: (sort: SortMode) => void;
}

export function FilterToolbar({
  activeTab,
  locale,
  facets,
  density,
  sortMode,
  onSelectTab,
  onSelectDensity,
  onSelectSort,
}: FilterToolbarProps) {
  const tabs: Array<{
    key: MediaTab;
    label: string;
    count: number;
    href: string;
    Icon: typeof ImageIcon;
  }> = [
    {
      key: 'photo',
      label: locale.tabPhotos,
      count: facets.photo,
      href: '#photo',
      Icon: ImageIcon,
    },
    {
      key: 'video',
      label: locale.tabVideos,
      count: facets.video,
      href: '#video',
      Icon: Film,
    },
  ];

  const sortOptions: Array<{ value: SortMode; label: string }> = [
    { value: 'latest', label: locale.sortLatest },
    { value: 'archive', label: locale.sortArchive },
    { value: 'prompt', label: locale.sortPromptFirst },
  ];

  const densityOptions: Array<{
    value: GridDensity;
    label: string;
    Icon: typeof Grid2x2;
  }> = [
    { value: 3, label: locale.density3, Icon: Grid2x2 },
    { value: 4, label: locale.density4, Icon: LayoutGrid },
    { value: 5, label: locale.density5, Icon: Grid3x3 },
  ];

  const activeSortLabel =
    sortOptions.find((opt) => opt.value === sortMode)?.label ?? locale.sortLatest;

  const sentinelRef = useRef<HTMLDivElement>(null);
  const [isStuck, setIsStuck] = useState(false);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    // Trigger sticky hairline only after the toolbar pins beneath the 56px header
    const observer = new IntersectionObserver(
      ([entry]) => setIsStuck(!entry.isIntersecting),
      { rootMargin: '-57px 0px 0px 0px', threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
      <div
        className={cn(
          'sticky top-14 z-30 border-b transition-[background-color,border-color,box-shadow] duration-200',
          isStuck
            ? 'border-border/55 bg-background/85 shadow-[0_1px_12px_rgba(0,0,0,0.03)] backdrop-blur-md dark:shadow-none'
            : 'border-transparent bg-background/95'
        )}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-8">
        {/* Minimalist 2-Tab Segmented Control: Photos / Videos */}
        <nav aria-label="Media category">
          <div
            role="tablist"
            className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5"
          >
            {tabs.map(({ key, label, count, href, Icon }) => {
              const isActive = activeTab === key;
              return (
                <a
                  key={key}
                  role="tab"
                  href={href}
                  aria-selected={isActive}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectTab(key);
                  }}
                  className={cn(
                    'relative inline-flex h-8 items-center gap-2 rounded-md px-3.5 text-xs font-medium tracking-wide transition-colors select-none',
                    isActive
                      ? 'text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="media-tab-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 460,
                        damping: 34,
                      }}
                      className="absolute inset-0 rounded-md bg-primary shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                  <span className="relative z-10">{label}</span>
                  <span
                    className={cn(
                      'relative z-10 font-mono text-[11px] tabular-nums',
                      isActive ? 'opacity-75' : 'opacity-55'
                    )}
                  >
                    {count}
                  </span>
                </a>
              );
            })}
          </div>
        </nav>

        {/* Right: Grid Density (3/4/5 cols on desktop) + Sort Dropdown */}
        <div className="flex shrink-0 items-center gap-2">
          <div
            role="group"
            aria-label={locale.densityLabel}
            className="hidden items-center rounded-md border border-border bg-surface p-0.5 lg:flex"
          >
            {densityOptions.map(({ value, label, Icon }) => {
              const isSelected = density === value;
              return (
                <Tooltip key={value}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={label}
                      aria-pressed={isSelected}
                      onClick={() => onSelectDensity(value)}
                      className={cn(
                        'relative inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm transition-colors',
                        isSelected
                          ? 'text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="active-density-pill"
                          transition={{
                            type: 'spring',
                            stiffness: 500,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded-sm bg-primary"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{label}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 rounded-md px-2.5 text-xs"
                aria-label={`${locale.sortLabel}: ${activeSortLabel}`}
              >
                <ArrowUpDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                <span className="hidden sm:inline">{activeSortLabel}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[10.5rem]">
              {sortOptions.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  onSelect={() => onSelectSort(opt.value)}
                  className={cn(
                    sortMode === opt.value &&
                      'bg-muted/70 font-medium text-foreground'
                  )}
                >
                  <span>{opt.label}</span>
                  {sortMode === opt.value && (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        </div>
      </div>
    </>
  );
}
