/**
 * [INPUT]: 依赖 react、react-dom/client、src/styles/* 与 src/App.tsx
 * [OUTPUT]: 挂载 React 应用至 #root 节点
 * [POS]: 前端入口文件，按 fonts -> reset -> tokens -> layout -> lightbox 顺序加载全局样式
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/fonts.css';
import '@/styles/reset.css';
import '@/styles/tokens.css';
import '@/styles/layout.css';
import '@/styles/lightbox.css';
import { App } from '@/App';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root container #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
