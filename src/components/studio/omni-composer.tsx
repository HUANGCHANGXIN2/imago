/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/components/providers.tsx、src/components/ui/*、src/components/studio/prompt-diff-card.tsx、src/lib/ai/models.ts、src/lib/studio-i18n.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 OmniComposer 首页双模创作指挥台（图片/视频切换、自适应提示词输入、内联优化器、参考图/首尾帧槽位、高级参数折叠与滚动底部悬浮 Dock）
 * [POS]: src/components/studio 的核心创作入口，接收画廊「做同款」草稿种子并向 /api/generations 提交异步任务
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  ArrowUp,
  Check,
  ChevronDown,
  CornerDownLeft,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { PromptDiffCard } from '@/components/studio/prompt-diff-card';
import { Badge } from '@/components/ui/badge';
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
  IMAGE_ASPECT_RATIOS,
  PROMPT_STYLE_PRESETS,
  VIDEO_ASPECT_RATIOS,
  getDefaultModelId,
  getModelsForMedia,
} from '@/lib/ai/models';
import { getStudioLocale } from '@/lib/studio-i18n';
import { cn } from '@/lib/utils';
import type {
  AspectRatio,
  GenerationJob,
  GenerationMediaType,
  PromptOptimizeResult,
  PromptStylePreset,
  ProviderCapabilities,
  StudioDraftSeed,
} from '@/types/studio';

interface OmniComposerProps {
  draftSeed: StudioDraftSeed | null;
  capabilities: ProviderCapabilities;
  onJobCreated: (job: GenerationJob) => void;
}

type UploadTarget = 'reference' | 'firstFrame' | 'lastFrame';

export function OmniComposer({
  draftSeed,
  capabilities,
  onJobCreated,
}: OmniComposerProps) {
  const { lang, showToast } = useAppContext();
  const s = getStudioLocale(lang);
  const promptInputId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<UploadTarget>('reference');

  const [mediaType, setMediaType] = useState<GenerationMediaType>('image');
  const [prompt, setPrompt] = useState('');
  const [optimizedEn, setOptimizedEn] = useState<string | null>(null);
  const [stylePreset, setStylePreset] = useState<PromptStylePreset>('editorial');
  const [modelId, setModelId] = useState<string>(() => getDefaultModelId('image'));
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('3:4');
  const [count, setCount] = useState<number>(1);
  const [durationSec, setDurationSec] = useState<5 | 10>(5);
  const [resolution, setResolution] = useState<'1K' | '2K' | '720p' | '1080p'>('1K');
  const [seed, setSeed] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [cameraMotion, setCameraMotion] = useState<
    'auto' | 'static' | 'push-in' | 'orbit' | 'pan'
  >('auto');
  const [withAudio, setWithAudio] = useState(false);
  const [referenceUrls, setReferenceUrls] = useState<string[]>([]);
  const [firstFrameUrl, setFirstFrameUrl] = useState<string | null>(null);
  const [lastFrameUrl, setLastFrameUrl] = useState<string | null>(null);
  const [sourceWorkSlug, setSourceWorkSlug] = useState<string | null>(null);
  const [parentJobId, setParentJobId] = useState<string | null>(null);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizeResult, setOptimizeResult] = useState<PromptOptimizeResult | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<UploadTarget | null>(null);
  const [showFloatingDock, setShowFloatingDock] = useState(false);

  const models = useMemo(() => getModelsForMedia(mediaType), [mediaType]);
  const ratios: readonly AspectRatio[] =
    mediaType === 'video' ? VIDEO_ASPECT_RATIOS : IMAGE_ASPECT_RATIOS;
  const activeModel =
    models.find((m) => m.id === modelId) ?? models[0];
  const activeProvider =
    mediaType === 'video' ? capabilities.video : capabilities.image;
  const isLive = activeProvider !== 'sandbox';

  // Switch media type cleanly while normalizing incompatible ratio/model/resolution
  const switchMediaType = useCallback((next: GenerationMediaType) => {
    setMediaType(next);
    setModelId(getDefaultModelId(next));
    setAspectRatio((prev) => {
      const allowed: readonly string[] =
        next === 'video' ? VIDEO_ASPECT_RATIOS : IMAGE_ASPECT_RATIOS;
      return allowed.includes(prev) ? prev : next === 'video' ? '16:9' : '3:4';
    });
    setResolution((prev) =>
      next === 'video'
        ? prev === '2K' || prev === '1080p'
          ? '1080p'
          : '720p'
        : prev === '1080p' || prev === '2K'
          ? '2K'
          : '1K'
    );
    setStylePreset((prev) =>
      next === 'video' && prev === 'editorial'
        ? 'motion'
        : next === 'image' && prev === 'motion'
          ? 'editorial'
          : prev
    );
    setOptimizeResult(null);
  }, []);

  // Ingest remix / image-to-video seed from gallery or queue
  useEffect(() => {
    if (!draftSeed) return;
    switchMediaType(draftSeed.mediaType);
    if (draftSeed.prompt) {
      setPrompt(draftSeed.prompt);
      setOptimizedEn(null);
    }
    if (draftSeed.aspectRatio) {
      setAspectRatio(draftSeed.aspectRatio);
    }
    if (draftSeed.mediaType === 'image' && draftSeed.referenceUrls) {
      setReferenceUrls(draftSeed.referenceUrls.slice(0, 3));
    }
    if (draftSeed.mediaType === 'video') {
      if (draftSeed.firstFrameUrl !== undefined) {
        setFirstFrameUrl(draftSeed.firstFrameUrl);
      }
      if (draftSeed.lastFrameUrl !== undefined) {
        setLastFrameUrl(draftSeed.lastFrameUrl);
      }
    }
    setSourceWorkSlug(draftSeed.sourceWorkSlug ?? null);
    setParentJobId(draftSeed.parentJobId ?? null);

    // Smoothly scroll back to composer and focus prompt input
    containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 260);
  }, [draftSeed, switchMediaType]);

  // Show sleek bottom floating dock when user scrolls down into waterfall
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setShowFloatingDock(!entry.isIntersecting);
      },
      { threshold: 0.08 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const uploadImageFile = useCallback(
    async (file: File, target: UploadTarget) => {
      setUploadingSlot(target);
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/uploads/reference', {
          method: 'POST',
          body: formData,
        });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          throw new Error(data.error || 'Upload failed');
        }
        if (target === 'reference') {
          setReferenceUrls((prev) => [...prev, data.url!].slice(0, 3));
        } else if (target === 'firstFrame') {
          setFirstFrameUrl(data.url);
        } else {
          setLastFrameUrl(data.url);
        }
        showToast(s.toastUploadDone);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Upload failed');
      } finally {
        setUploadingSlot(null);
      }
    },
    [s.toastUploadDone, showToast]
  );

  const openFilePicker = useCallback((target: UploadTarget) => {
    uploadTargetRef.current = target;
    fileInputRef.current?.click();
  }, []);

  const handlePaste = useCallback(
    (e: ClipboardEvent<HTMLTextAreaElement>) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const imageItem = items.find((item) => item.type.startsWith('image/'));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (!file) return;
      e.preventDefault();
      const target: UploadTarget =
        mediaType === 'video'
          ? firstFrameUrl
            ? 'lastFrame'
            : 'firstFrame'
          : 'reference';
      void uploadImageFile(file, target);
    },
    [firstFrameUrl, mediaType, uploadImageFile]
  );

  const handleOptimize = useCallback(async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      showToast(s.toastPromptRequired);
      textareaRef.current?.focus();
      return;
    }
    setIsOptimizing(true);
    try {
      const res = await fetch('/api/prompts/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          mediaType,
          stylePreset,
          sourceWorkSlug,
        }),
      });
      const payload = (await res.json()) as PromptOptimizeResult & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || 'Optimization failed');
      }
      setOptimizeResult(payload);
      showToast(s.toastOptimized);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Optimization failed');
    } finally {
      setIsOptimizing(false);
    }
  }, [mediaType, prompt, s.toastOptimized, s.toastPromptRequired, showToast, sourceWorkSlug, stylePreset]);

  const submitGeneration = useCallback(async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      showToast(s.toastPromptRequired);
      textareaRef.current?.focus();
      return;
    }
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/generations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaType,
          model: activeModel.id,
          promptRaw: trimmed,
          promptOptimized: optimizedEn,
          parentJobId,
          params: {
            aspectRatio,
            count: mediaType === 'image' ? count : 1,
            durationSec: mediaType === 'video' ? durationSec : undefined,
            resolution,
            seed: seed.trim() ? Number(seed.trim()) : null,
            negativePrompt: negativePrompt.trim() || undefined,
            cameraMotion: mediaType === 'video' ? cameraMotion : undefined,
            withAudio: mediaType === 'video' ? withAudio : undefined,
            referenceUrls: mediaType === 'image' ? referenceUrls : [],
            firstFrameUrl: mediaType === 'video' ? firstFrameUrl : null,
            lastFrameUrl: mediaType === 'video' ? lastFrameUrl : null,
            sourceWorkSlug,
          },
        }),
      });
      const payload = (await res.json()) as {
        job?: GenerationJob;
        error?: string;
      };
      if (!res.ok || !payload.job) {
        throw new Error(payload.error || 'Failed to queue job');
      }
      onJobCreated(payload.job);
      setOptimizeResult(null);
      showToast(s.toastJobSubmitted);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to queue job');
    } finally {
      setIsSubmitting(false);
    }
  }, [
    activeModel.id,
    aspectRatio,
    cameraMotion,
    count,
    durationSec,
    firstFrameUrl,
    isSubmitting,
    lastFrameUrl,
    mediaType,
    negativePrompt,
    onJobCreated,
    optimizedEn,
    parentJobId,
    prompt,
    referenceUrls,
    resolution,
    s.toastJobSubmitted,
    s.toastPromptRequired,
    seed,
    showToast,
    sourceWorkSlug,
    withAudio,
  ]);

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitGeneration();
  };

  // IME-safe Cmd/Ctrl+Enter shortcut
  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
        return;
      }
      void submitGeneration();
    }
  };

  const hasContent =
    Boolean(prompt.trim()) ||
    referenceUrls.length > 0 ||
    Boolean(firstFrameUrl) ||
    Boolean(lastFrameUrl);

  return (
    <>
      <section
        ref={containerRef}
        aria-label="IMAGO Creation Workbench"
        className="mx-auto w-full max-w-[1440px] px-4 pb-2 pt-4 sm:px-8 sm:pt-6"
      >
        <div className="mx-auto max-w-3xl">
          <form
            onSubmit={handleFormSubmit}
            className="rounded-2xl border border-border-strong bg-surface/95 shadow-sm transition-colors focus-within:border-foreground"
          >
            {/* Hidden file input for reference / first-frame / last-frame uploads */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  void uploadImageFile(file, uploadTargetRef.current);
                }
              }}
            />

            {/* Top Mode Switcher + Provider Status */}
            <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2.5">
              <div
                role="tablist"
                aria-label="Generation medium"
                className="inline-flex items-center rounded-lg border border-border bg-background p-0.5"
              >
                {(['image', 'video'] as const).map((mode) => {
                  const active = mediaType === mode;
                  const Icon = mode === 'video' ? Film : ImageIcon;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchMediaType(mode)}
                      className={cn(
                        'relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors',
                        active
                          ? 'text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="studio-mode-pill"
                          transition={{
                            type: 'spring',
                            stiffness: 460,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded-md bg-primary"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                      <span className="relative z-10">
                        {mode === 'video' ? s.modeVideo : s.modeImage}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {hasContent && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrompt('');
                      setOptimizedEn(null);
                      setOptimizeResult(null);
                      setReferenceUrls([]);
                      setFirstFrameUrl(null);
                      setLastFrameUrl(null);
                      setSourceWorkSlug(null);
                      setParentJobId(null);
                    }}
                    className="cursor-pointer rounded-md px-2 py-1 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {s.clearDraft}
                  </button>
                )}

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge
                      variant={isLive ? 'default' : 'outline'}
                      className="cursor-help gap-1.5 font-mono text-[10px] tracking-wider"
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          isLive ? 'bg-primary-foreground' : 'bg-muted-foreground'
                        )}
                        aria-hidden="true"
                      />
                      {isLive
                        ? `${s.liveBadge} · ${activeProvider}`
                        : s.sandboxBadge}
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs leading-relaxed">
                    {isLive ? s.liveHint : s.sandboxHint}
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* Prompt Input Area */}
            <div className="px-4 pb-2 pt-3">
              <label htmlFor={promptInputId} className="sr-only">
                {s.promptLabel}
              </label>
              <textarea
                ref={textareaRef}
                id={promptInputId}
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  setOptimizedEn(null);
                }}
                onKeyDown={handleTextareaKeyDown}
                onPaste={handlePaste}
                placeholder={
                  mediaType === 'video' ? s.placeholderVideo : s.placeholderImage
                }
                rows={3}
                className="composer-textarea bg-transparent text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75 focus:outline-none"
              />

              {/* Inline Prompt Optimizer Bar + Visual Slots */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                {/* Adaptive Visual Slots */}
                <div className="flex flex-wrap items-center gap-2">
                  {mediaType === 'image' ? (
                    <>
                      {referenceUrls.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="group relative h-9 w-9 overflow-hidden rounded-md border border-border bg-muted"
                        >
                          <img
                            src={url}
                            alt={`${s.addReference} ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            aria-label="Remove reference"
                            onClick={() =>
                              setReferenceUrls((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                      {referenceUrls.length < 3 && (
                        <button
                          type="button"
                          disabled={uploadingSlot !== null}
                          onClick={() => openFilePicker('reference')}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-border-strong bg-background px-2.5 text-[11px] text-muted-foreground transition-colors hover:border-foreground hover:text-foreground disabled:opacity-50"
                        >
                          {uploadingSlot === 'reference' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ImagePlus className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {uploadingSlot === 'reference'
                              ? s.uploadingRef
                              : s.addReference}
                          </span>
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      {/* First Frame Slot */}
                      {firstFrameUrl ? (
                        <div className="group relative flex h-9 items-center gap-1.5 rounded-md border border-border bg-background pr-2">
                          <img
                            src={firstFrameUrl}
                            alt={s.firstFrame}
                            className="h-full w-9 rounded-l-[5px] object-cover"
                          />
                          <span className="font-mono text-[10px] text-foreground">
                            {s.firstFrame}
                          </span>
                          <button
                            type="button"
                            aria-label="Remove first frame"
                            onClick={() => setFirstFrameUrl(null)}
                            className="ml-0.5 cursor-pointer text-muted-foreground hover:text-foreground"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={uploadingSlot !== null}
                          onClick={() => openFilePicker('firstFrame')}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-border-strong bg-background px-2.5 text-[11px] text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
                        >
                          {uploadingSlot === 'firstFrame' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ImagePlus className="h-3.5 w-3.5" />
                          )}
                          <span>{s.firstFrame}</span>
                        </button>
                      )}

                      {(firstFrameUrl || lastFrameUrl) && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label={s.swapFrames}
                              onClick={() => {
                                const prevFirst = firstFrameUrl;
                                setFirstFrameUrl(lastFrameUrl);
                                setLastFrameUrl(prevFirst);
                              }}
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                              <ArrowLeftRight className="h-3 w-3" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>{s.swapFrames}</TooltipContent>
                        </Tooltip>
                      )}

                      {/* Last Frame Slot */}
                      {lastFrameUrl ? (
                        <div className="group relative flex h-9 items-center gap-1.5 rounded-md border border-border bg-background pr-2">
                          <img
                            src={lastFrameUrl}
                            alt={s.lastFrame}
                            className="h-full w-9 rounded-l-[5px] object-cover"
                          />
                          <span className="font-mono text-[10px] text-foreground">
                            {s.lastFrame}
                          </span>
                          <button
                            type="button"
                            aria-label="Remove last frame"
                            onClick={() => setLastFrameUrl(null)}
                            className="ml-0.5 cursor-pointer text-muted-foreground hover:text-foreground"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={uploadingSlot !== null}
                          onClick={() => openFilePicker('lastFrame')}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-border-strong bg-background px-2.5 text-[11px] text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
                        >
                          {uploadingSlot === 'lastFrame' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ImagePlus className="h-3.5 w-3.5" />
                          )}
                          <span>{s.lastFrame}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Inline Prompt Optimizer Trigger + Style Preset */}
                <div className="flex items-center gap-1.5">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-2 font-mono text-[11px] text-muted-foreground"
                      >
                        <span>{s.presets[stylePreset]}</span>
                        <ChevronDown className="h-3 w-3 opacity-60" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {PROMPT_STYLE_PRESETS.map((preset) => (
                        <DropdownMenuItem
                          key={preset}
                          onSelect={() => setStylePreset(preset)}
                          className={cn(
                            stylePreset === preset &&
                              'bg-muted/70 font-medium text-foreground'
                          )}
                        >
                          <span>{s.presets[preset]}</span>
                          {stylePreset === preset && (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isOptimizing || !prompt.trim()}
                    onClick={() => void handleOptimize()}
                    className="h-7 gap-1.5 rounded-md px-2.5 text-[11px]"
                  >
                    {isOptimizing ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    <span>
                      {isOptimizing ? s.optimizingPrompt : s.optimizePrompt}
                    </span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Inline Bilingual Prompt Optimization Diff Card */}
            <AnimatePresence initial={false}>
              {optimizeResult && (
                <PromptDiffCard
                  result={optimizeResult}
                  onApply={(appliedText, enVersion) => {
                    setPrompt(appliedText);
                    setOptimizedEn(enVersion);
                    setOptimizeResult(null);
                    textareaRef.current?.focus();
                  }}
                  onDismiss={() => setOptimizeResult(null)}
                />
              )}
            </AnimatePresence>

            {/* Collapsible Advanced Settings Tray */}
            <AnimatePresence initial={false}>
              {showAdvanced && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="overflow-hidden border-t border-border/70 bg-background/60"
                >
                  <div className="grid grid-cols-1 gap-3 px-4 py-3 sm:grid-cols-3">
                    {/* Resolution */}
                    <div className="space-y-1">
                      <span className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        {s.resolutionLabel}
                      </span>
                      <div className="inline-flex w-full rounded-md border border-border bg-surface p-0.5">
                        {(mediaType === 'video'
                          ? (['720p', '1080p'] as const)
                          : (['1K', '2K'] as const)
                        ).map((resOpt) => (
                          <button
                            key={resOpt}
                            type="button"
                            onClick={() => setResolution(resOpt)}
                            className={cn(
                              'flex-1 cursor-pointer rounded-sm py-1 font-mono text-[11px] transition-colors',
                              resolution === resOpt
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                            )}
                          >
                            {resOpt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {mediaType === 'image' ? (
                      <>
                        {/* Seed */}
                        <div className="space-y-1">
                          <label className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                            {s.seedLabel}
                          </label>
                          <Input
                            type="number"
                            value={seed}
                            onChange={(e) => setSeed(e.target.value)}
                            placeholder={s.seedPlaceholder}
                            className="h-8 font-mono text-xs"
                          />
                        </div>
                        {/* Negative Prompt */}
                        <div className="space-y-1">
                          <label className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                            {s.negativeLabel}
                          </label>
                          <Input
                            type="text"
                            value={negativePrompt}
                            onChange={(e) => setNegativePrompt(e.target.value)}
                            placeholder={s.negativePlaceholder}
                            className="h-8 text-xs"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Camera Motion */}
                        <div className="space-y-1">
                          <span className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                            {s.motionLabel}
                          </span>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 w-full justify-between text-xs"
                              >
                                <span>{s.cameraMotions[cameraMotion]}</span>
                                <ChevronDown className="h-3 w-3 opacity-60" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                              {(
                                ['auto', 'static', 'push-in', 'orbit', 'pan'] as const
                              ).map((m) => (
                                <DropdownMenuItem
                                  key={m}
                                  onSelect={() => setCameraMotion(m)}
                                >
                                  <span>{s.cameraMotions[m]}</span>
                                  {cameraMotion === m && (
                                    <Check className="h-3.5 w-3.5" />
                                  )}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>

                        {/* Ambient Audio Toggle */}
                        <div className="space-y-1">
                          <span className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                            {s.audioLabel}
                          </span>
                          <Button
                            type="button"
                            variant={withAudio ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setWithAudio((v) => !v)}
                            className="h-8 w-full justify-center gap-1.5 text-xs"
                          >
                            {withAudio ? (
                              <Volume2 className="h-3.5 w-3.5" />
                            ) : (
                              <VolumeX className="h-3.5 w-3.5" />
                            )}
                            <span>{withAudio ? 'ON' : 'OFF'}</span>
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Compact Parameter Toolbar + Primary Generate CTA */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Model Picker */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 rounded-md px-2.5 text-xs"
                    >
                      <span className="font-medium">{activeModel.label}</span>
                      <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">
                        {activeModel.etaLabel}
                      </span>
                      <ChevronDown className="h-3 w-3 opacity-60" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-[14rem]">
                    {models.map((m) => (
                      <DropdownMenuItem
                        key={m.id}
                        onSelect={() => setModelId(m.id)}
                        className={cn(
                          'flex items-center justify-between gap-3',
                          m.id === activeModel.id &&
                            'bg-muted/70 font-medium text-foreground'
                        )}
                      >
                        <div>
                          <div className="text-xs">{m.label}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {m.badge} · {m.etaLabel}
                          </div>
                        </div>
                        {m.id === activeModel.id && (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        )}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Aspect Ratio Picker */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1 rounded-md px-2.5 font-mono text-xs"
                    >
                      <span>{aspectRatio}</span>
                      <ChevronDown className="h-3 w-3 opacity-60" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {ratios.map((r) => (
                      <DropdownMenuItem
                        key={r}
                        onSelect={() => setAspectRatio(r)}
                        className={cn(
                          'font-mono',
                          aspectRatio === r && 'bg-muted/70 font-medium'
                        )}
                      >
                        <span>{r}</span>
                        {aspectRatio === r && <Check className="h-3.5 w-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Image Count OR Video Duration */}
                {mediaType === 'image' ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 rounded-md px-2.5 font-mono text-xs"
                      >
                        <span>{count}P</span>
                        <ChevronDown className="h-3 w-3 opacity-60" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {[1, 2, 4].map((n) => (
                        <DropdownMenuItem
                          key={n}
                          onSelect={() => setCount(n)}
                          className={cn(
                            'font-mono',
                            count === n && 'bg-muted/70 font-medium'
                          )}
                        >
                          <span>
                            {n} {s.countLabel}
                          </span>
                          {count === n && <Check className="h-3.5 w-3.5" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 rounded-md px-2.5 font-mono text-xs"
                      >
                        <span>{durationSec}s</span>
                        <ChevronDown className="h-3 w-3 opacity-60" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {([5, 10] as const).map((sec) => (
                        <DropdownMenuItem
                          key={sec}
                          onSelect={() => setDurationSec(sec)}
                          className={cn(
                            'font-mono',
                            durationSec === sec && 'bg-muted/70 font-medium'
                          )}
                        >
                          <span>{sec}s</span>
                          {durationSec === sec && (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                {/* Advanced Settings Popover Trigger */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant={showAdvanced ? 'secondary' : 'ghost'}
                      size="icon"
                      className="h-8 w-8 rounded-md"
                      aria-label={s.advancedLabel}
                      aria-expanded={showAdvanced}
                      onClick={() => setShowAdvanced((v) => !v)}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{s.advancedLabel}</TooltipContent>
                </Tooltip>
              </div>

              {/* Primary Submit CTA */}
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting || !prompt.trim()}
                className="h-8 gap-1.5 rounded-md px-3.5 text-xs font-medium"
              >
                {isSubmitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {isSubmitting
                    ? s.submitting
                    : mediaType === 'video'
                      ? s.generateVideo
                      : s.generateImage}
                </span>
                <kbd className="ml-0.5 hidden items-center gap-0.5 rounded bg-primary-foreground/15 px-1 py-0.5 font-mono text-[9px] sm:inline-flex">
                  ⌘<CornerDownLeft className="h-2.5 w-2.5" />
                </kbd>
              </Button>
            </div>
          </form>
        </div>
      </section>

      {/* Scroll-Triggered Bottom Floating Composer Dock */}
      <AnimatePresence>
        {showFloatingDock && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4"
          >
            <button
              type="button"
              onClick={() => {
                containerRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
                window.setTimeout(() => textareaRef.current?.focus(), 320);
              }}
              className="pointer-events-auto flex w-full max-w-md cursor-pointer items-center justify-between gap-3 rounded-full border border-border-strong bg-background/90 py-2 pl-4 pr-2 text-left shadow-lg backdrop-blur-md transition-colors hover:border-foreground"
            >
              <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-foreground" />
                <span className="truncate">
                  {prompt.trim() || s.dockPlaceholder}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-3 py-1 font-mono text-[11px] font-medium text-primary-foreground">
                <span>{s.dockExpand}</span>
                <ArrowUp className="h-3 w-3" />
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
