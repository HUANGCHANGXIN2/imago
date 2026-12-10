/**
 * [INPUT]: 依赖 react 与 src/lib/utils.ts
 * [OUTPUT]: 导出 shadcn/ui Skeleton 单色流光骨架屏原语
 * [POS]: src/components/ui 的加载占位组件，用于提示词按需拉取与大图加载过渡
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('skeleton-shimmer rounded-sm', className)}
      aria-hidden="true"
      {...props}
    />
  );
}
