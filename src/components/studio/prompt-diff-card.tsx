/**
 * [INPUT]: 依赖 motion/react、lucide-react、src/components/providers.tsx、src/components/ui/*、src/lib/studio-i18n.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 PromptDiffCard 内联双语提示词优化对比浮板（展示改写说明、中文/EN 双版本与一键采用操作）
 * [POS]: src/components/studio 的提示词优化展示单元，内嵌于 OmniComposer 输入区下方
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { motion } from 'motion/react';
import { Check, Sparkles, X } from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getStudioLocale } from '@/lib/studio-i18n';
import type { PromptOptimizeResult } from '@/types/studio';

interface PromptDiffCardProps {
  result: PromptOptimizeResult;
  onApply: (text: string, optimizedText: string) => void;
  onDismiss: () => void;
}

export function PromptDiffCard({
  result,
  onApply,
  onDismiss,
}: PromptDiffCardProps) {
  const { lang } = useAppContext();
  const s = getStudioLocale(lang);

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="mx-3 mb-2.5 rounded-xl border border-border bg-background/95 p-3"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
          <span className="font-mono text-[11px] font-medium tracking-wide text-foreground">
            {s.optimizeHeading}
          </span>
          <Badge variant="outline" className="h-5 px-1.5 font-mono text-[10px]">
            {s.presets[result.stylePreset]}
          </Badge>
          {result.provider === 'sandbox' && (
            <Badge variant="secondary" className="h-5 px-1.5 font-mono text-[9px]">
              {s.sandboxBadge}
            </Badge>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label={s.dismissDiff}
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {result.rationale && (
        <p className="mb-2.5 text-[11px] leading-relaxed text-muted-foreground">
          {result.rationale}
        </p>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="flex flex-col justify-between gap-2 rounded-lg border border-border/80 bg-surface p-2.5">
          <div className="space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              中文
            </span>
            <p className="text-xs leading-relaxed text-foreground">
              {result.promptZh}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 w-full gap-1.5 text-[11px]"
            onClick={() => onApply(result.promptZh, result.promptEn)}
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            {s.applyZh}
          </Button>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-lg border border-border/80 bg-surface p-2.5">
          <div className="space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              EN
            </span>
            <p className="text-xs leading-relaxed text-foreground">
              {result.promptEn}
            </p>
          </div>
          <Button
            type="button"
            variant="default"
            size="sm"
            className="h-7 w-full gap-1.5 text-[11px]"
            onClick={() => onApply(result.promptEn, result.promptEn)}
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            {s.applyEn}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
