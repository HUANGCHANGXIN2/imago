/**
 * [INPUT]: 依赖 lucide-react、src/components/frame-logo.tsx 与 src/components/providers.tsx
 * [OUTPUT]: 导出 SiteFooter 极简黑白页脚组件（FRAME 标志、档案声明与返回顶部）
 * [POS]: src/components 的页尾栏，仅含档案声明与返回顶部，复用于画廊页与详情页
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { ArrowUp } from 'lucide-react';
import { FrameLogo } from '@/components/frame-logo';
import { useAppContext } from '@/components/providers';

export function SiteFooter() {
  const { locale } = useAppContext();

  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-6 font-mono text-[11px] tracking-wide text-muted-foreground sm:px-8">
        <div className="inline-flex items-center gap-2">
          <FrameLogo className="h-3.5 w-3.5 text-foreground" />
          <span>{locale.footerNote}</span>
        </div>

        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="inline-flex cursor-pointer items-center gap-1.5 transition-colors hover:text-foreground"
        >
          <span>{locale.backToTop}</span>
          <ArrowUp className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    </footer>
  );
}
