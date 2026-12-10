/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/components/ui/*、src/components/providers.tsx 与 /api/works/[slug]/prompt
 * [OUTPUT]: 导出 PromptPanel 结构化提示词面板（按需 API 拉取、骨架屏流光、字符数统计与弹簧 Copy->Check 动效）
 * [POS]: src/components 的独立提示词展示单元，复用于分屏灯箱与 /works/[slug] 详情页
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Sparkles } from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { WorkPromptResponse } from '@/types/portfolio';

const promptCache = new Map<string, WorkPromptResponse>();

interface PromptPanelProps {
  slug: string;
  hasPrompt: boolean;
  onPromptReady?: (promptText: string | null) => void;
  copiedSignal?: number;
}

export function PromptPanel({
  slug,
  hasPrompt,
  onPromptReady,
  copiedSignal = 0,
}: PromptPanelProps) {
  const { locale, copyText } = useAppContext();
  const [data, setData] = useState<WorkPromptResponse | null>(
    () => promptCache.get(slug) ?? null
  );
  const [loading, setLoading] = useState<boolean>(
    () => hasPrompt && !promptCache.has(slug)
  );
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
    setError(null);

    if (!hasPrompt) {
      setData(null);
      setLoading(false);
      onPromptReady?.(null);
      return;
    }

    const cached = promptCache.get(slug);
    if (cached) {
      setData(cached);
      setLoading(false);
      onPromptReady?.(cached.prompt);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setData(null);

    fetch(`/api/works/${encodeURIComponent(slug)}/prompt`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch prompt (${res.status})`);
        }
        return (await res.json()) as WorkPromptResponse;
      })
      .then((payload) => {
        promptCache.set(slug, payload);
        setData(payload);
        setLoading(false);
        onPromptReady?.(payload.prompt);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Failed to load prompt');
        setLoading(false);
        onPromptReady?.(null);
      });

    return () => controller.abort();
  }, [slug, hasPrompt, onPromptReady]);

  useEffect(() => {
    if (copiedSignal > 0) {
      setCopied(true);
      const timer = window.setTimeout(() => setCopied(false), 1800);
      return () => window.clearTimeout(timer);
    }
  }, [copiedSignal]);

  const handleCopy = useCallback(async () => {
    if (!data?.prompt) return;
    await copyText(data.prompt, locale.copiedPrompt);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }, [data, copyText, locale.copiedPrompt]);

  if (!hasPrompt) {
    return (
      <div className="rounded-md border border-dashed border-border bg-surface/60 px-3.5 py-4 text-xs leading-relaxed text-muted-foreground">
        {locale.noPrompt}
      </div>
    );
  }

  const charCount = data?.prompt?.length ?? 0;

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-md border border-border bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-foreground">
            <Sparkles className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
            {locale.promptHeading}
          </span>
          {!loading && charCount > 0 && (
            <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
              {charCount.toLocaleString()} {locale.promptChars}
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={loading || !data?.prompt}
          onClick={handleCopy}
          className="h-7 gap-1.5 px-2 font-mono text-[11px]"
        >
          <AnimatePresence mode="wait" initial={false}>
            {copied ? (
              <motion.span
                key="check"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                className="inline-flex items-center gap-1 text-foreground"
              >
                <Check className="h-3 w-3" aria-hidden="true" />
                <span>{locale.copiedPrompt}</span>
              </motion.span>
            ) : (
              <motion.span
                key="copy"
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.85, opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="inline-flex items-center gap-1"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>{locale.copyPrompt}</span>
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </div>

      <div className="min-h-[120px] max-h-[300px] overflow-y-auto p-3.5 overscroll-contain">
        {loading ? (
          <div className="space-y-2.5" aria-busy="true" aria-label="Loading prompt">
            <Skeleton className="h-3 w-5/6" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-11/12" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ) : error ? (
          <p role="alert" className="font-mono text-xs text-muted-foreground">
            {error}
          </p>
        ) : data?.prompt ? (
          <motion.pre
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            tabIndex={0}
            className="m-0 whitespace-pre-wrap break-words font-mono text-[11.5px] leading-[1.7] text-muted-foreground"
          >
            <code>{data.prompt}</code>
          </motion.pre>
        ) : (
          <p className="text-xs text-muted-foreground">{locale.noPrompt}</p>
        )}
      </div>
    </div>
  );
}
