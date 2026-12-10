/**
 * [INPUT]: 依赖 react、motion/react、lucide-react 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 WorkCard 3:4 极简黑白画廊卡片组件（点击回传 DOMRect 支持卡片原点 FLIP 展开动效）
 * [POS]: src/components 的画廊网格单元格，标记 data-work-slug 便于灯箱关闭时精准回弹定位
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useRef } from 'react';
import { motion } from 'motion/react';
import { Layers, Play, Sparkles } from 'lucide-react';
import type { WorkListItem } from '@/types/portfolio';

export interface CardOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface WorkCardProps {
  work: WorkListItem;
  index: number;
  onOpen: (work: WorkListItem, rect: CardOriginRect | null) => void;
}

export function WorkCard({ work, index, onOpen }: WorkCardProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const isLcp = index < 2;
  const isAboveFold = index < 10;
  const isMulti = !work.isVideo && work.imageCount > 1;
  const delay = Math.min((index % 10) * 0.02, 0.18);

  return (
    <motion.article
      layout="position"
      data-work-slug={work.slug}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.24, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.985 }}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className="group relative"
    >
      <a
        href={`/works/${encodeURIComponent(work.slug)}`}
        aria-label={work.displayTitle}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
            return;
          }
          e.preventDefault();
          const rect = frameRef.current?.getBoundingClientRect();
          onOpen(
            work,
            rect
              ? {
                  left: rect.left,
                  top: rect.top,
                  width: rect.width,
                  height: rect.height,
                }
              : null
          );
        }}
        className="block focus-visible:outline-none"
      >
        <div
          ref={frameRef}
          className="relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-border bg-surface transition-colors duration-200 group-hover:border-border-strong group-focus-visible:ring-2 group-focus-visible:ring-ring"
        >
          {work.coverUrl && (
            <img
              src={work.coverUrl}
              alt={work.media[0]?.alt || work.displayTitle}
              width={work.coverWidth || 900}
              height={work.coverHeight || 1200}
              draggable={false}
              fetchPriority={isLcp ? 'high' : undefined}
              loading={isAboveFold ? undefined : 'lazy'}
              decoding={isAboveFold ? 'sync' : 'async'}
              className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          )}

          {/* Subtle monochrome scrim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/5 to-transparent opacity-0 transition-opacity duration-250 group-hover:opacity-100 group-focus-visible:opacity-100"
          />

          {/* Bottom metadata whisper */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 opacity-0 translate-y-1 transition-all duration-250 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-medium tracking-wide text-zinc-50">
                {work.displayTitle}
              </p>
              {work.date && (
                <p className="mt-0.5 font-mono text-[10px] tabular-nums text-zinc-300/90">
                  #{work.no} · {work.date}
                </p>
              )}
            </div>
          </div>

          {/* Minimal floating frosted pill badges */}
          {(work.hasPrompt || work.isVideo || isMulti) && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-2 flex items-center gap-1"
            >
              {work.hasPrompt && (
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-zinc-950/70 text-zinc-100 backdrop-blur-md">
                  <Sparkles className="h-2.5 w-2.5" />
                </span>
              )}
              {work.isVideo ? (
                <span className="inline-flex h-5 items-center gap-1 rounded-full border border-white/20 bg-zinc-950/70 px-1.5 font-mono text-[9px] text-zinc-100 backdrop-blur-md">
                  <Play className="h-2.5 w-2.5 fill-current" />
                </span>
              ) : isMulti ? (
                <span className="inline-flex h-5 items-center gap-1 rounded-full border border-white/20 bg-zinc-950/70 px-1.5 font-mono text-[10px] tabular-nums text-zinc-100 backdrop-blur-md">
                  <Layers className="h-2.5 w-2.5" />
                  <span>{work.imageCount}</span>
                </span>
              ) : null}
            </div>
          )}
        </div>
      </a>
    </motion.article>
  );
}
