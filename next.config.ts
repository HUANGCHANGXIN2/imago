/**
 * [INPUT]: 依赖 next 的 NextConfig 类型定义
 * [OUTPUT]: 导出 Next.js 应用配置（关闭内置图片优化以直连本地/R2 CDN 静态资产）
 * [POS]: 根构建配置，驱动 App Router 服务端渲染与 API Route Handlers
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  reactStrictMode: true,
};

export default nextConfig;
