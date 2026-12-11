/**
 * [INPUT]: 依赖 lucide-react、src/components/providers.tsx、src/components/ui/*、src/lib/studio-i18n.ts 与 src/types/*
 * [OUTPUT]: 导出 MyCreationsGrid 我的作品网格组件与 generationJobToWorkItem 转换工具（使生成产物无缝复用 WorkLightbox 与 OriginalImageViewer）
 * [POS]: src/components/studio 的个人生成历史画廊视图，挂载于画廊第三标签「我的作品」
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  AlertCircle,
  Eye,
  Film,
  Image as ImageIcon,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getStudioLocale } from '@/lib/studio-i18n';
import { cn } from '@/lib/utils';
import type { WorkListItem } from '@/types/portfolio';
import type { GenerationJob } from '@/types/studio';

export function generationJobToWorkItem(job: GenerationJob): WorkListItem {
  const first = job.outputAssets[0];
  const isVideo = job.mediaType === 'video';
  const title = job.promptRaw.trim().slice(0, 42) || 'IMAGO Studio Creation';
  const coverUrl = isVideo
    ? first?.posterUrl || job.params.firstFrameUrl || ''
    : first?.url || '';

  return {
    id: job.id,
    slug: `creation-${job.id}`,
    no: 0,
    date: job.createdAt.slice(0, 10),
    title,
    displayTitle: title,
    tags: [job.model, job.params.aspectRatio, job.provider.toUpperCase()],
    hasPrompt: true,
    promptSource: job.promptOptimized ? 'inferred' : 'original',
    isVideo,
    videoUrl: isVideo ? first?.url || null : null,
    coverUrl,
    coverWidth: first?.width || 896,
    coverHeight: first?.height || 1152,
    imageCount: isVideo ? 0 : job.outputAssets.length,
    media: isVideo
      ? []
      : job.outputAssets.map((asset, idx) => ({
          index: idx,
          mediaType: 'image',
          url: asset.url,
          thumbUrl: asset.url,
          width: asset.width,
          height: asset.height,
          alt: title,
        })),
    detailUrl: null,
  };
}

interface MyCreationsGridProps {
  jobs: GenerationJob[];
  onInspectJob: (job: GenerationJob) => void;
  onReuseJob: (job: GenerationJob) => void;
  onSendToVideo: (job: GenerationJob) => void;
  onDeleteJob: (jobId: string) => void;
}

export function MyCreationsGrid({
  jobs,
  onInspectJob,
  onReuseJob,
  onSendToVideo,
  onDeleteJob,
}: MyCreationsGridProps) {
  const { lang } = useAppContext();
  const s = getStudioLocale(lang);

  if (jobs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface/50 px-6 py-20 text-center">
        <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background text-muted-foreground">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium text-foreground">
          {s.creationsEmptyTitle}
        </p>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
          {s.creationsEmptyDesc}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {jobs.map((job) => {
        const isRunning = job.status === 'queued' || job.status === 'running';
        const firstAsset = job.outputAssets[0];
        const previewUrl =
          job.mediaType === 'video'
            ? firstAsset?.posterUrl || job.params.firstFrameUrl || ''
            : firstAsset?.url || '';

        return (
          <article
            key={job.id}
            className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-border-strong"
          >
            <div className="relative aspect-[4/5] w-full overflow-hidden bg-muted/60">
              {isRunning ? (
                <div className="skeleton-shimmer flex h-full w-full flex-col items-center justify-center gap-3 p-6">
                  {job.mediaType === 'video' ? (
                    <Film className="h-6 w-6 text-muted-foreground" />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-muted-foreground" />
                  )}
                  <div className="w-full max-w-[180px] space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                      <span>
                        {job.mediaType === 'video'
                          ? s.statusRunningVideo
                          : s.statusRunningImage}
                      </span>
                      <span className="tabular-nums">{job.progress}%</span>
                    </div>
                    <progress
                      className="imago-progress"
                      value={job.progress}
                      max={100}
                      aria-label={job.promptRaw.slice(0, 40)}
                    />
                  </div>
                </div>
              ) : job.status === 'failed' ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-5 text-center">
                  <AlertCircle className="h-5 w-5 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    {job.errorMessage || s.statusFailed}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onInspectJob(job)}
                  className="relative block h-full w-full cursor-pointer text-left"
                >
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={job.promptRaw.slice(0, 60)}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Film className="h-6 w-6 text-muted-foreground" />
                    </div>
                  )}
                  {job.mediaType === 'video' && (
                    <span className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-sm">
                      <Play className="size-3.5 translate-x-[0.5px] fill-white" />
                    </span>
                  )}
                  {job.outputAssets.length > 1 && (
                    <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/65 px-2 py-0.5 font-mono text-[10px] text-white backdrop-blur-sm">
                      {job.outputAssets.length}P
                    </span>
                  )}
                </button>
              )}

              {/* Top-left subtle model/provider badge */}
              <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
                <Badge
                  variant="overlay"
                  className="font-mono text-[10px] uppercase tracking-wider"
                >
                  {job.mediaType === 'video' ? s.modeVideo : s.modeImage} ·{' '}
                  {job.params.aspectRatio}
                </Badge>
                {job.provider === 'sandbox' && (
                  <Badge
                    variant="overlay"
                    className="font-mono text-[9px] uppercase tracking-wider opacity-85"
                  >
                    {s.sandboxBadge}
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
              <div className="space-y-1">
                <p className="line-clamp-2 text-xs leading-relaxed text-foreground">
                  {job.promptRaw}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  {job.model}
                  {job.params.durationSec ? ` · ${job.params.durationSec}s` : ''} ·{' '}
                  {job.createdAt.slice(0, 10)}
                </p>
              </div>

              <div className="flex items-center justify-between gap-1.5 border-t border-border/70 pt-2.5">
                <div className="flex items-center gap-1">
                  {job.status === 'succeeded' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 px-2 text-[11px]"
                      onClick={() => onInspectJob(job)}
                    >
                      <Eye className="h-3 w-3" />
                      {s.actionPreview}
                    </Button>
                  )}
                  {job.status === 'succeeded' &&
                    job.mediaType === 'image' &&
                    firstAsset && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1 px-2 text-[11px]"
                        onClick={() => onSendToVideo(job)}
                      >
                        <Film className="h-3 w-3" />
                        {s.actionToVideo}
                      </Button>
                    )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={cn('h-7 gap-1 px-2 text-[11px]')}
                    onClick={() => onReuseJob(job)}
                  >
                    <RotateCcw className="h-3 w-3" />
                    {s.actionReuse}
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  aria-label={s.actionDelete}
                  onClick={() => onDeleteJob(job.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
