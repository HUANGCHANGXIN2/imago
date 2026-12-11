/**
 * [INPUT]: 依赖 lucide-react、src/components/ui/tooltip.tsx、src/lib/studio-i18n.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 ComposerMediaSlots（按图片/视频模式自适应渲染参考图槽位或首尾帧槽位与互换控制）
 * [POS]: src/components/studio 的视觉参考输入单元，被 OmniComposer 组合调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { ArrowLeftRight, ImagePlus, Loader2, X } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { StudioLocale } from '@/lib/studio-i18n';
import type { GenerationMediaType } from '@/types/studio';

export type ComposerUploadTarget = 'reference' | 'firstFrame' | 'lastFrame';

interface ComposerMediaSlotsProps {
  mediaType: GenerationMediaType;
  locale: StudioLocale;
  referenceUrls: string[];
  firstFrameUrl: string | null;
  lastFrameUrl: string | null;
  uploadingSlot: ComposerUploadTarget | null;
  onOpenPicker: (target: ComposerUploadTarget) => void;
  onRemoveReference: (index: number) => void;
  onClearFirstFrame: () => void;
  onClearLastFrame: () => void;
  onSwapFrames: () => void;
}

export function ComposerMediaSlots({
  mediaType,
  locale: s,
  referenceUrls,
  firstFrameUrl,
  lastFrameUrl,
  uploadingSlot,
  onOpenPicker,
  onRemoveReference,
  onClearFirstFrame,
  onClearLastFrame,
  onSwapFrames,
}: ComposerMediaSlotsProps) {
  if (mediaType === 'image') {
    return (
      <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => onRemoveReference(idx)}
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
            onClick={() => onOpenPicker('reference')}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-border-strong bg-background px-2.5 text-[11px] text-muted-foreground transition-colors hover:border-foreground hover:text-foreground disabled:opacity-50"
          >
            {uploadingSlot === 'reference' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5" />
            )}
            <span>
              {uploadingSlot === 'reference' ? s.uploadingRef : s.addReference}
            </span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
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
            onClick={onClearFirstFrame}
            className="ml-0.5 cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploadingSlot !== null}
          onClick={() => onOpenPicker('firstFrame')}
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
              onClick={onSwapFrames}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeftRight className="h-3 w-3" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{s.swapFrames}</TooltipContent>
        </Tooltip>
      )}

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
            onClick={onClearLastFrame}
            className="ml-0.5 cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploadingSlot !== null}
          onClick={() => onOpenPicker('lastFrame')}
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
  );
}
