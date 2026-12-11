/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/components/providers.tsx、src/components/ui/*、src/lib/studio-i18n.ts、src/lib/utils.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 ActiveQueueStrip 实时生成任务轨组件（原生无障碍 progress 进度条、aria-live 完成播报、查看/转视频/复用快捷动作）
 * [POS]: src/components/studio 的异步任务反馈带，位于 OmniComposer 正下方、灵感画廊上方
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Eye,
  Film,
  Image as ImageIcon,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getStudioLocale } from '@/lib/studio-i18n';
import { cn } from '@/lib/utils';
import type { GenerationJob } from '@/types/studio';

interface ActiveQueueStripProps {
  jobs: GenerationJob[];
  onInspectJob: (job: GenerationJob) => void;
  onReuseJob: (job: GenerationJob) => void;
  onSendToVideo: (job: GenerationJob) => void;
  onDeleteJob: (jobId: string) => void;
  onOpenMyCreations: () => void;
}

export function ActiveQueueStrip({
  jobs,
  onInspectJob,
  onReuseJob,
  onSendToVideo,
  onDeleteJob,
  onOpenMyCreations,
}: ActiveQueueStripProps) {
  const { lang } = useAppContext();
  const s = getStudioLocale(lang);
  const [collapsed, setCollapsed] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const prevStatusesRef = useRef<Map<string, string>>(new Map());

  const activeCount = jobs.filter(
    (j) => j.status === 'queued' || j.status === 'running'
  ).length;
  const recentJobs = jobs.slice(0, 6);

  // Announce job completion politely without stealing keyboard focus
  useEffect(() => {
    const prev = prevStatusesRef.current;
    for (const job of jobs) {
      const oldStatus = prev.get(job.id);
      if (
        oldStatus &&
        oldStatus !== 'succeeded' &&
        job.status === 'succeeded'
      ) {
        setLiveAnnouncement(
          `${job.mediaType === 'video' ? s.modeVideo : s.modeImage}: ${s.statusSucceeded}`
        );
      } else if (
        oldStatus &&
        oldStatus !== 'failed' &&
        job.status === 'failed'
      ) {
        setLiveAnnouncement(
          `${job.mediaType === 'video' ? s.modeVideo : s.modeImage}: ${s.statusFailed}`
        );
      }
    }
    const nextMap = new Map<string, string>();
    for (const job of jobs) nextMap.set(job.id, job.status);
    prevStatusesRef.current = nextMap;
  }, [jobs, s.modeImage, s.modeVideo, s.statusFailed, s.statusSucceeded]);

  if (recentJobs.length === 0) return null;

  return (
    <section
      id="studio-active-queue"
      aria-label={s.queueTitle}
      className="mx-auto w-full max-w-[1440px] px-4 pt-3 sm:px-8"
    >
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <div className="rounded-xl border border-border bg-surface/80 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                'inline-block h-2 w-2 rounded-full',
                activeCount > 0
                  ? 'animate-pulse bg-foreground'
                  : 'bg-muted-foreground/50'
              )}
              aria-hidden="true"
            />
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-foreground">
              {s.queueTitle}
            </h2>
            {activeCount > 0 && (
              <Badge variant="default" className="h-5 px-1.5 font-mono text-[10px]">
                {activeCount} {s.queueRunningCount}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenMyCreations}
              className="cursor-pointer rounded-md px-2 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {s.tabCreations} ({jobs.length})
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand queue' : 'Collapse queue'}
              aria-expanded={!collapsed}
            >
              {collapsed ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden border-t border-border/70"
            >
              <div className="grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 lg:grid-cols-3">
                {recentJobs.map((job) => {
                  const isRunning =
                    job.status === 'queued' || job.status === 'running';
                  const firstAsset = job.outputAssets[0];
                  const thumbSrc =
                    firstAsset?.mediaType === 'video'
                      ? firstAsset.posterUrl || job.params.firstFrameUrl || ''
                      : firstAsset?.url || '';

                  return (
                    <article
                      key={job.id}
                      className="group flex items-stretch gap-3 rounded-lg border border-border bg-background p-2.5 transition-colors hover:border-border-strong"
                    >
                      {/* Thumbnail / Developing Shimmer */}
                      <button
                        type="button"
                        disabled={job.status !== 'succeeded'}
                        onClick={() => onInspectJob(job)}
                        aria-label={s.actionPreview}
                        className={cn(
                          'relative h-16 w-16 shrink-0 overflow-hidden rounded-md border border-border bg-muted/60',
                          job.status === 'succeeded' && 'cursor-pointer'
                        )}
                      >
                        {isRunning ? (
                          <div className="skeleton-shimmer flex h-full w-full items-center justify-center">
                            {job.mediaType === 'video' ? (
                              <Film className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ImageIcon className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                        ) : job.status === 'failed' ? (
                          <div className="flex h-full w-full items-center justify-center bg-muted">
                            <AlertCircle className="h-4 w-4 text-muted-foreground" />
                          </div>
                        ) : thumbSrc ? (
                          <>
                            <img
                              src={thumbSrc}
                              alt={job.promptRaw.slice(0, 40)}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            {job.mediaType === 'video' && (
                              <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                                <Play className="h-3.5 w-3.5 fill-white" />
                              </span>
                            )}
                          </>
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            {job.mediaType === 'video' ? (
                              <Film className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ImageIcon className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                        )}
                      </button>

                      {/* Meta + Progress + Instant Handoff Actions */}
                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-1 text-xs font-medium text-foreground">
                            {job.promptRaw}
                          </p>
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                            {job.params.aspectRatio}
                          </span>
                        </div>

                        {isRunning ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                              <span>
                                {job.status === 'queued'
                                  ? s.statusQueued
                                  : job.mediaType === 'video'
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
                        ) : job.status === 'failed' ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-[10px] text-muted-foreground">
                              {job.errorMessage || s.statusFailed}
                            </span>
                            <button
                              type="button"
                              onClick={() => onReuseJob(job)}
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-foreground hover:bg-muted"
                            >
                              <RotateCcw className="h-3 w-3" />
                              {s.actionReuse}
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onInspectJob(job)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border px-1.5 py-0.5 font-mono text-[10px] text-foreground transition-colors hover:bg-muted"
                              >
                                <Eye className="h-3 w-3" />
                                {s.actionPreview}
                              </button>
                              {job.mediaType === 'image' && firstAsset && (
                                <button
                                  type="button"
                                  onClick={() => onSendToVideo(job)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border px-1.5 py-0.5 font-mono text-[10px] text-foreground transition-colors hover:bg-muted"
                                >
                                  <Film className="h-3 w-3" />
                                  {s.actionToVideo}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onReuseJob(job)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                              >
                                <RotateCcw className="h-3 w-3" />
                                {s.actionReuse}
                              </button>
                            </div>

                            <button
                              type="button"
                              aria-label={s.actionDelete}
                              onClick={() => onDeleteJob(job.id)}
                              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-60 transition-colors hover:bg-muted hover:text-foreground hover:opacity-100"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
