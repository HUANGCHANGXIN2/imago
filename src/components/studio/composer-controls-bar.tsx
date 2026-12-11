/**
 * [INPUT]: 依赖 motion/react、lucide-react、src/components/ui/*、src/lib/studio-i18n.ts、src/lib/utils.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 ComposerControlsBar（可折叠高级参数抽屉、模型/画幅/张数/时长下拉菜单与主生成提交按钮）
 * [POS]: src/components/studio 的底部参数控制与提交单元，被 OmniComposer 组合调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  CornerDownLeft,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
import type { StudioLocale } from '@/lib/studio-i18n';
import { cn } from '@/lib/utils';
import type {
  AspectRatio,
  GenerationMediaType,
  StudioModelOption,
} from '@/types/studio';

interface ComposerControlsBarProps {
  mediaType: GenerationMediaType;
  locale: StudioLocale;
  models: readonly StudioModelOption[];
  activeModel: StudioModelOption;
  ratios: readonly AspectRatio[];
  aspectRatio: AspectRatio;
  count: number;
  durationSec: 5 | 10;
  resolution: '1K' | '2K' | '720p' | '1080p';
  seed: string;
  negativePrompt: string;
  cameraMotion: 'auto' | 'static' | 'push-in' | 'orbit' | 'pan';
  withAudio: boolean;
  showAdvanced: boolean;
  isSubmitting: boolean;
  canSubmit: boolean;
  onSelectModel: (modelId: string) => void;
  onSelectRatio: (ratio: AspectRatio) => void;
  onSelectCount: (count: number) => void;
  onSelectDuration: (sec: 5 | 10) => void;
  onSelectResolution: (res: '1K' | '2K' | '720p' | '1080p') => void;
  onChangeSeed: (value: string) => void;
  onChangeNegativePrompt: (value: string) => void;
  onSelectCameraMotion: (
    motion: 'auto' | 'static' | 'push-in' | 'orbit' | 'pan'
  ) => void;
  onToggleAudio: () => void;
  onToggleAdvanced: () => void;
}

export function ComposerControlsBar({
  mediaType,
  locale: s,
  models,
  activeModel,
  ratios,
  aspectRatio,
  count,
  durationSec,
  resolution,
  seed,
  negativePrompt,
  cameraMotion,
  withAudio,
  showAdvanced,
  isSubmitting,
  canSubmit,
  onSelectModel,
  onSelectRatio,
  onSelectCount,
  onSelectDuration,
  onSelectResolution,
  onChangeSeed,
  onChangeNegativePrompt,
  onSelectCameraMotion,
  onToggleAudio,
  onToggleAdvanced,
}: ComposerControlsBarProps) {
  return (
    <>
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
                      onClick={() => onSelectResolution(resOpt)}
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
                  <div className="space-y-1">
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {s.seedLabel}
                    </label>
                    <Input
                      type="number"
                      value={seed}
                      onChange={(e) => onChangeSeed(e.target.value)}
                      placeholder={s.seedPlaceholder}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {s.negativeLabel}
                    </label>
                    <Input
                      type="text"
                      value={negativePrompt}
                      onChange={(e) => onChangeNegativePrompt(e.target.value)}
                      placeholder={s.negativePlaceholder}
                      className="h-8 text-xs"
                    />
                  </div>
                </>
              ) : (
                <>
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
                            onSelect={() => onSelectCameraMotion(m)}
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

                  <div className="space-y-1">
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {s.audioLabel}
                    </span>
                    <Button
                      type="button"
                      variant={withAudio ? 'default' : 'outline'}
                      size="sm"
                      onClick={onToggleAudio}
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

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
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
                  onSelect={() => onSelectModel(m.id)}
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
                  onSelect={() => onSelectRatio(r)}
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
                    onSelect={() => onSelectCount(n)}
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
                    onSelect={() => onSelectDuration(sec)}
                    className={cn(
                      'font-mono',
                      durationSec === sec && 'bg-muted/70 font-medium'
                    )}
                  >
                    <span>{sec}s</span>
                    {durationSec === sec && <Check className="h-3.5 w-3.5" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant={showAdvanced ? 'secondary' : 'ghost'}
                size="icon"
                className="h-8 w-8 rounded-md"
                aria-label={s.advancedLabel}
                aria-expanded={showAdvanced}
                onClick={onToggleAdvanced}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{s.advancedLabel}</TooltipContent>
          </Tooltip>
        </div>

        <Button
          type="submit"
          size="sm"
          disabled={isSubmitting || !canSubmit}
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
    </>
  );
}
