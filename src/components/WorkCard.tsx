/**
 * [INPUT]: 依赖 src/types/portfolio.ts 的 WorkItem、src/data/loader.ts 与 src/components/Icons.tsx
 * [OUTPUT]: 导出 WorkCard 3:4 画廊作品卡片组件
 * [POS]: src/components 的画廊网格单元格，负责封面加载优先级、角标展示与点击开启灯箱
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { WorkItem } from '@/types/portfolio';
import { resolveLocalAssetUrl } from '@/data/loader';
import { PlayIcon, StackIcon } from '@/components/Icons';

interface WorkCardProps {
  work: WorkItem;
  index: number;
  onOpen: (work: WorkItem) => void;
}

export function WorkCard({ work, index, onOpen }: WorkCardProps) {
  const firstMedia = work.media[0];
  const imgSrc = resolveLocalAssetUrl(
    work.coverImage || firstMedia?.thumbPath || firstMedia?.localPath
  );
  const title = work.displayTitle || work.title;
  const isMulti = !work.isVideo && (work.imageCount > 1 || work.media.length > 1);
  const width = work.coverWidth || firstMedia?.width || 900;
  const height = work.coverHeight || firstMedia?.height || 1200;

  const isLcp = index < 2;
  const isAboveFold = index < 8;

  return (
    <article
      className="sl-work"
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <a
        href={`/works/${encodeURIComponent(work.slug)}`}
        className="sl-card-trigger"
        aria-label={title}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onOpen(work);
        }}
      >
        <div className="sl-card-frame">
          {imgSrc && (
            <img
              className="sl-card-img"
              src={imgSrc}
              alt={firstMedia?.alt || title}
              width={width}
              height={height}
              draggable={false}
              fetchPriority={isLcp ? 'high' : undefined}
              loading={isAboveFold ? undefined : 'lazy'}
              decoding={isAboveFold ? 'sync' : 'async'}
            />
          )}
          <span className="sl-card-scrim" aria-hidden="true" />

          {(work.isVideo || isMulti || work.hasPrompt) && (
            <span className="sl-card-badges" aria-hidden="true">
              {work.hasPrompt && <span className="sl-badge-dot" />}
              {work.isVideo ? (
                <span className="sl-badge-icon">
                  <PlayIcon />
                </span>
              ) : isMulti ? (
                <span className="sl-badge-icon">
                  <StackIcon />
                </span>
              ) : null}
            </span>
          )}
        </div>
      </a>
    </article>
  );
}
