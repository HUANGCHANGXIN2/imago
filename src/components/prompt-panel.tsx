/**
 * [INPUT]: 依赖 react、motion/react、lucide-react、src/components/ui/*、src/components/providers.tsx、src/lib/utils.ts、src/types/portfolio.ts 与 /api/works/[slug]/prompt
 * [OUTPUT]: 导出 PromptPanel 双语结构化提示词面板（默认中文的 中文/EN 分段切换、原始/AI反推来源徽章、按需 API 拉取、骨架屏流光、字符数统计与弹簧 Copy->Check 动效）
 * [POS]: src/components 的独立提示词展示单元，复用于图片与视频作品的分屏灯箱与 /works/[slug] 详情页
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Sparkles } from 'lucide-react';
import { useAppContext } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type {
  PromptLang,
  PromptSource,
  WorkPromptResponse,
} from '@/types/portfolio';

const promptCache = new Map<string, WorkPromptResponse>();
const inflightPrompts = new Map<string, Promise<WorkPromptResponse>>();

function fetchPromptOnce(slug: string): Promise<WorkPromptResponse> {
  const cached = promptCache.get(slug);
  if (cached) return Promise.resolve(cached);

  const existing = inflightPrompts.get(slug);
  if (existing) return existing;

  const request = fetch(`/api/works/${encodeURIComponent(slug)}/prompt`, {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch prompt (${res.status})`);
      }
      const payload = (await res.json()) as WorkPromptResponse;
      promptCache.set(slug, payload);
      return payload;
    })
    .finally(() => {
      inflightPrompts.delete(slug);
    });

  inflightPrompts.set(slug, request);
  return request;
}

interface PromptPanelProps {
  slug: string;
  hasPrompt: boolean;
  promptSource?: PromptSource | null;
  inlinePrompt?: {
    promptZh: string | null;
    promptEn: string | null;
  } | null;
  onPromptReady?: (promptText: string | null) => void;
  copiedSignal?: number;
}

export function PromptPanel({
  slug,
  hasPrompt,
  promptSource = null,
  inlinePrompt = null,
  onPromptReady,
  copiedSignal = 0,
}: PromptPanelProps) {
  const { locale, copyText } = useAppContext();
  const instanceId = useId();
  const copiedTimerRef = useRef<number | null>(null);
  const [promptLang, setPromptLang] = useState<PromptLang>('zh');
  const [data, setData] = useState<WorkPromptResponse | null>(
    () => promptCache.get(slug) ?? null
  );
  const [loading, setLoading] = useState<boolean>(
    () => hasPrompt && !promptCache.has(slug)
  );
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const scheduleCopiedReset = useCallback(() => {
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    setCopied(true);
    copiedTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copiedTimerRef.current = null;
    }, 1800);
  }, []);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
    setPromptLang('zh');
    setCopied(false);
    setError(null);

    if (inlinePrompt) {
      setData({
        slug,
        hasPrompt: Boolean(inlinePrompt.promptZh || inlinePrompt.promptEn),
        prompt: inlinePrompt.promptZh || inlinePrompt.promptEn,
        promptZh: inlinePrompt.promptZh,
        promptEn: inlinePrompt.promptEn,
        promptSource: promptSource ?? 'original',
        accessTier: 'public',
        updatedAt: new Date().toISOString(),
        dataSource: 'local',
      });
      setLoading(false);
      return;
    }

    if (!hasPrompt) {
      setData(null);
      setLoading(false);
      return;
    }

    const cached = promptCache.get(slug);
    if (cached) {
      setData(cached);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setData(null);

    fetchPromptOnce(slug)
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load prompt');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, hasPrompt, inlinePrompt, promptSource]);

  const { zhText, enText, effectiveLang, activePromptText } = useMemo(() => {
    const zh = data?.promptZh?.trim() || null;
    const en = data?.promptEn?.trim() || null;
    const legacy = data?.prompt?.trim() || null;

    const resolvedLang: PromptLang =
      promptLang === 'zh'
        ? zh
          ? 'zh'
          : en
            ? 'en'
            : 'zh'
        : en
          ? 'en'
          : zh
            ? 'zh'
            : 'en';

    const resolvedText =
      resolvedLang === 'zh'
        ? (zh ?? en ?? legacy)
        : (en ?? zh ?? legacy);

    return {
      zhText: zh,
      enText: en,
      effectiveLang: resolvedLang,
      activePromptText: resolvedText,
    };
  }, [data, promptLang]);

  useEffect(() => {
    onPromptReady?.(hasPrompt ? activePromptText : null);
  }, [hasPrompt, activePromptText, onPromptReady]);

  useEffect(() => {
    if (copiedSignal > 0) {
      scheduleCopiedReset();
    }
  }, [copiedSignal, scheduleCopiedReset]);

  const handleCopy = useCallback(async () => {
    if (!activePromptText) return;
    await copyText(activePromptText, locale.copiedPrompt);
    scheduleCopiedReset();
  }, [activePromptText, copyText, locale.copiedPrompt, scheduleCopiedReset]);

  if (!hasPrompt) {
    return (
      <div className="rounded-md border border-dashed border-border bg-surface/60 px-3.5 py-4 text-xs leading-relaxed text-muted-foreground">
        {locale.noPrompt}
      </div>
    );
  }

  const activeSource: PromptSource | null =
    data?.promptSource ?? promptSource ?? null;
  const sourceLabel =
    activeSource === 'inferred'
      ? locale.promptSourceInferred
      : activeSource === 'original'
        ? locale.promptSourceOriginal
        : null;

  const charCount = activePromptText?.length ?? 0;

  const langOptions: Array<{
    value: PromptLang;
    label: string;
    htmlLang: string;
    available: boolean;
  }> = [
    {
      value: 'zh',
      label: locale.promptLangZh,
      htmlLang: 'zh-CN',
      available: loading ? true : Boolean(zhText || (!enText && activePromptText)),
    },
    {
      value: 'en',
      label: locale.promptLangEn,
      htmlLang: 'en',
      available: loading ? true : Boolean(enText),
    },
  ];

  return (
    <div className="flex shrink-0 flex-col overflow-hidden rounded-md border border-border bg-surface lg:min-h-0 lg:flex-1 lg:shrink">
      {/* Header: PROMPT heading + monochrome source indicator + 中文/EN segmented toggle */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-foreground">
            <Sparkles className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
            {locale.promptHeading}
          </span>
          {sourceLabel && activeSource && (
            <Badge
              variant="outline"
              data-prompt-source={activeSource}
              className={cn(
                'pointer-events-none shrink-0 rounded-sm px-1.5 py-0 font-mono text-[10px] font-normal leading-4 tracking-normal',
                activeSource === 'inferred'
                  ? 'border-dashed border-border-strong bg-muted/50 text-muted-foreground'
                  : 'border-border-strong bg-background text-foreground/85'
              )}
            >
              {sourceLabel}
            </Badge>
          )}
        </div>

        <div
          role="group"
          aria-label={locale.promptLangLabel}
          className="inline-flex shrink-0 items-center rounded-md border border-border bg-background/80 p-0.5"
        >
          {langOptions.map((opt) => {
            const isSelected = effectiveLang === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                lang={opt.htmlLang}
                data-prompt-lang={opt.value}
                aria-pressed={isSelected}
                disabled={loading || !opt.available}
                onClick={() => setPromptLang(opt.value)}
                className={cn(
                  'relative inline-flex min-h-6 min-w-[30px] cursor-pointer items-center justify-center rounded-sm px-2 text-[11px] font-medium leading-none tracking-wide transition-colors select-none disabled:cursor-not-allowed disabled:opacity-40',
                  opt.value === 'en' && 'font-mono text-[10px]',
                  isSelected
                    ? 'text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {isSelected && (
                  <motion.span
                    layoutId={`prompt-lang-pill-${instanceId}`}
                    transition={{
                      type: 'spring',
                      stiffness: 500,
                      damping: 34,
                    }}
                    className="absolute inset-0 rounded-sm bg-primary"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Prompt Content */}
      <div className="min-h-[120px] max-h-[42dvh] overflow-y-auto p-3.5 overscroll-contain lg:min-h-0 lg:max-h-none lg:flex-1">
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
        ) : activePromptText ? (
          <motion.pre
            key={`${slug}-${effectiveLang}`}
            lang={effectiveLang === 'zh' ? 'zh-CN' : 'en'}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            tabIndex={0}
            className={cn(
              'm-0 whitespace-pre-wrap break-words text-foreground/85',
              effectiveLang === 'zh'
                ? 'font-sans text-[12.5px] leading-[1.75]'
                : 'font-mono text-[11.5px] leading-[1.7]'
            )}
          >
            <code>{activePromptText}</code>
          </motion.pre>
        ) : (
          <p className="text-xs text-muted-foreground">{locale.noPrompt}</p>
        )}
      </div>

      {/* Footer: Character Count + Copy Active Language Button */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border/80 bg-background/40 px-3.5 py-1.5">
        <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
          {!loading && charCount > 0
            ? `${charCount.toLocaleString()} ${locale.promptChars}`
            : '\u00A0'}
        </span>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={loading || !activePromptText}
          onClick={handleCopy}
          className="min-h-7 h-7 gap-1.5 px-2 font-mono text-[11px]"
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
    </div>
  );
}
