/**
 * [INPUT]: 依赖 react、motion/react 与 lucide-react 的 Check 图标
 * [OUTPUT]: 导出 ToastFloating 极简黑白弹簧悬浮提示组件
 * [POS]: src/components/ui 的全局反馈通知条，用于提示词/邮箱复制成功反馈
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';

interface ToastFloatingProps {
  message: string | null;
}

export function ToastFloating({ message }: ToastFloatingProps) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          key="global-toast"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 460, damping: 30 }}
          className="fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-full border border-border-strong bg-primary px-4 py-2 font-mono text-xs tracking-wide text-primary-foreground shadow-2xl"
        >
          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
