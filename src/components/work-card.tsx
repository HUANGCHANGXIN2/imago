/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/lib/utils.ts 与 src/types/portfolio.ts
 * [OUTPUT]: 导出 WorkCard 瀑布流自适应比例画廊卡片组件（保留自然纵横比、小红书式微缩 LQIP 高斯模糊预加载渐显、卡片原点 FLIP 回传 DOMRect；仅视频卡片保留圆形播放标记）与 getClampedAspectRatio 工具
 * [POS]: src/components 的画廊网格单元格，标记 data-work-slug 便于灯箱关闭时精准回弹定位
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Play, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WorkListItem } from '@/types/portfolio';

export interface CardOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const MIN_CARD_ASPECT = 0.52;
const MAX_CARD_ASPECT = 1.85;

export function getClampedAspectRatio(
  width?: number | null,
  height?: number | null
): number {
  const w = width && width > 0 ? width : 900;
  const h = height && height > 0 ? height : 1200;
  const ratio = w / h;
  return Math.max(MIN_CARD_ASPECT, Math.min(MAX_CARD_ASPECT, ratio));
}

interface WorkCardProps {
  work: WorkListItem;
  index: number;
  onOpen: (work: WorkListItem, rect: CardOriginRect | null) => void;
  onRemix?: (work: WorkListItem) => void;
  remixLabel?: string;
}

export function WorkCard({
  work,
  index,
  onOpen,
  onRemix,
  remixLabel = '做同款',
}: WorkCardProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);

  const isLcp = index < 2;
  const isAboveFold = index < 12;
  const delay = Math.min((index % 12) * 0.018, 0.16);
  const aspectRatio = getClampedAspectRatio(work.coverWidth, work.coverHeight);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [work.coverUrl]);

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
      className={cn('group relative', !isAboveFold && 'card-deferred')}
    >
      <button
        type="button"
        aria-label={work.displayTitle}
        onClick={() => {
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
        className="block w-full cursor-pointer text-left focus-visible:outline-none"
      >
        <div
          ref={frameRef}
          style={{ aspectRatio: String(aspectRatio) }}
          className="relative w-full overflow-hidden rounded-lg border border-border bg-muted/70 transition-colors duration-200 group-hover:border-border-strong group-focus-visible:ring-2 group-focus-visible:ring-ring"
        >
          {/* Layer 0: Instant Gaussian-blurred LQIP ambient placeholder (Xiaohongshu style) */}
          {work.coverBlurDataUrl ? (
            <img
              src={work.coverBlurDataUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              className={cn(
                'pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover object-center blur-[18px] transition-opacity duration-500 ease-out will-change-[opacity]',
                loaded ? 'opacity-0' : 'opacity-100'
              )}
            />
          ) : (
            <div
              aria-hidden="true"
              className={cn(
                'skeleton-shimmer pointer-events-none absolute inset-0 transition-opacity duration-500',
                loaded ? 'opacity-0' : 'opacity-100'
              )}
            />
          )}

          {/* Layer 1: High-res cover with progressive blur-to-sharp reveal + hover zoom */}
          {work.coverUrl && (
            <div className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]">
              <img
                ref={imgRef}
                src={work.coverUrl}
                alt={work.media[0]?.alt || work.displayTitle}
                width={work.coverWidth || 900}
                height={work.coverHeight || 1200}
                draggable={false}
                fetchPriority={isLcp ? 'high' : undefined}
                loading={isAboveFold ? undefined : 'lazy'}
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={() => setLoaded(true)}
                className={cn(
                  'h-full w-full object-cover object-center transition-[opacity,filter,transform] duration-500 ease-out will-change-[opacity,filter,transform] motion-reduce:transition-none',
                  loaded
                    ? 'scale-100 opacity-100 blur-0'
                    : 'scale-[1.05] opacity-0 blur-md'
                )}
              />
            </div>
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

          {/* Top-right overlay: circular video play indicator */}
          {work.isVideo && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-2 flex items-center"
            >
              <span
                data-video-badge
                className="flex size-7 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white shadow-sm backdrop-blur-sm transition-transform duration-200 group-hover:scale-110"
              >
                <Play className="size-3 translate-x-[0.5px] fill-white text-white" />
              </span>
            </div>
          )}
        </div>
      </button>

      {/* Top-left hover quick action: Remix into IMAGO Workbench */}
      {onRemix && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemix(work);
          }}
          className="absolute left-2 top-2 z-10 inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2.5 text-[11px] font-medium text-white opacity-0 shadow-sm backdrop-blur-md transition-all duration-200 hover:bg-black/80 focus-visible:opacity-100 group-hover:opacity-100"
        >
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          <span>{remixLabel}</span>
        </button>
      )}
    </motion.article>
  );
}
