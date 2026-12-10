/**
 * [INPUT]: 读取环境变量 NEXT_PUBLIC_CDN_BASE_URL 与 src/types/portfolio.ts 的 CdnMode
 * [OUTPUT]: 导出 getCdnMode 与 resolveAssetUrl 工具函数
 * [POS]: src/lib 的静态资产寻址层，无缝切换本地 public/assets/ 与 R2/S3 CDN 域名
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { CdnMode } from '@/types/portfolio';

function normalizeBaseUrl(raw?: string): string {
  if (!raw) return '';
  return raw.trim().replace(/\/+$/, '');
}

export function getCdnBaseUrl(): string {
  return normalizeBaseUrl(process.env.NEXT_PUBLIC_CDN_BASE_URL);
}

export function getCdnMode(): CdnMode {
  return getCdnBaseUrl() ? 'cdn' : 'local';
}

export function resolveAssetUrl(rawPath?: string | null): string {
  if (!rawPath) return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  // Reject unexpected remote hotlinks — scraped assets must come from /assets/...
  if (/^https?:\/\//i.test(trimmed)) return '';

  let normalized = trimmed;
  if (normalized.startsWith('public/assets/')) {
    normalized = `/${normalized.slice('public/'.length)}`;
  } else if (normalized.startsWith('/public/assets/')) {
    normalized = `/${normalized.slice('/public/'.length)}`;
  } else if (normalized.startsWith('assets/')) {
    normalized = `/${normalized}`;
  } else if (!normalized.startsWith('/')) {
    normalized = `/${normalized}`;
  }

  const cdnBase = getCdnBaseUrl();
  if (cdnBase && normalized.startsWith('/assets/')) {
    return `${cdnBase}${normalized}`;
  }
  return normalized;
}
