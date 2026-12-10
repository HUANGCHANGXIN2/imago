/**
 * [INPUT]: 依赖 clsx 与 tailwind-merge
 * [OUTPUT]: 导出 cn 类名合并工具函数
 * [POS]: src/lib 的样式合并原语，供全部 shadcn/ui 与业务组件复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
