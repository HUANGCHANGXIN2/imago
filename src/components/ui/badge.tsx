/**
 * [INPUT]: 依赖 react、class-variance-authority 与 src/lib/utils.ts
 * [OUTPUT]: 导出 shadcn/ui Badge 组件与 badgeVariants 变体工厂
 * [POS]: src/components/ui 的标签与角标原语，呈现高对比极简黑白胶囊与描边样式
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-muted text-foreground',
        outline: 'border-border bg-transparent text-muted-foreground hover:border-border-strong hover:text-foreground',
        overlay: 'border-white/20 bg-zinc-950/75 text-zinc-50 backdrop-blur-md',
      },
    },
    defaultVariants: {
      variant: 'outline',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
