/**
 * [INPUT]: 依赖 src/types/portfolio.ts 与本地 /data/*.json 接口
 * [OUTPUT]: 导出 loadPortfolioBundle、resolveLocalAssetUrl 与 DEFAULT_TAG_ORDER
 * [POS]: src/data 的唯一数据加载器，拉取 site.json / works.json / design-spec.json / drive-manifest.json 并保证零外链资产路径
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type {
  DesignSpec,
  DriveManifest,
  PortfolioBundle,
  SiteData,
  WorkItem,
  WorksPayload,
} from '@/types/portfolio';

export const DEFAULT_TAG_ORDER = [
  'film',
  'rain',
  'indoor',
  'wafu',
  'guofeng',
  'seaside',
  'daily',
  'fashion',
] as const;

export function resolveLocalAssetUrl(rawPath?: string | null): string {
  if (!rawPath) return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  // Never emit remote hotlinks for media assets
  if (/^https?:\/\//i.test(trimmed)) return '';
  if (trimmed.startsWith('/assets/')) return trimmed;
  if (trimmed.startsWith('assets/')) return `/${trimmed}`;
  if (trimmed.startsWith('public/assets/')) {
    return `/${trimmed.slice('public/'.length)}`;
  }
  if (trimmed.startsWith('/public/assets/')) {
    return `/${trimmed.slice('/public/'.length)}`;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

async function fetchJson<T>(url: string, optional = false): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      if (optional) return null;
      throw new Error(`Failed to load ${url} (${response.status})`);
    }
    return (await response.json()) as T;
  } catch (err) {
    if (optional) return null;
    throw err;
  }
}

export async function loadPortfolioBundle(): Promise<PortfolioBundle> {
  const [site, worksRaw, designSpec, driveManifest] = await Promise.all([
    fetchJson<SiteData>('/data/site.json'),
    fetchJson<WorksPayload | WorkItem[]>('/data/works.json'),
    fetchJson<DesignSpec>('/data/design-spec.json', true),
    fetchJson<DriveManifest>('/data/drive-manifest.json', true),
  ]);

  if (!site) {
    throw new Error('Missing /data/site.json');
  }

  let worksPayload: WorksPayload;
  if (Array.isArray(worksRaw)) {
    worksPayload = {
      totalWorks: worksRaw.length,
      tagOrder: [...DEFAULT_TAG_ORDER],
      works: worksRaw,
    };
  } else if (worksRaw && Array.isArray(worksRaw.works)) {
    worksPayload = worksRaw;
  } else {
    throw new Error('Missing or invalid /data/works.json');
  }

  return {
    site,
    worksPayload,
    designSpec,
    driveManifest,
  };
}
