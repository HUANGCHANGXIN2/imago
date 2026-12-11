/**
 * [INPUT]: 无外部模块依赖，定义 FRAME 画廊前后端共享的领域数据契约
 * [OUTPUT]: 导出 ThemeMode、LangCode、GridDensity、SortMode、PromptSource、PromptLang、WorkMediaItem、WorkListItem、WorkDetailItem、WorkPromptResponse、WorksApiResponse、HealthApiResponse
 * [POS]: src/types 的唯一契约层，在类型层面隔离列表元数据与按需拉取的双语提示词文本
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export type ThemeMode = 'dark' | 'light';
export type LangCode = 'zh' | 'en' | 'ja' | 'ko';
export type DataSourceMode = 'neon' | 'local';
export type CdnMode = 'cdn' | 'local';
export type GridDensity = 3 | 4 | 5;
export type SortMode = 'latest' | 'archive' | 'prompt';
export type PromptSource = 'original' | 'inferred';
export type PromptLang = 'zh' | 'en';

export interface WorkMediaItem {
  index: number;
  mediaType: 'image' | 'video';
  url: string;
  thumbUrl: string;
  width?: number;
  height?: number;
  alt: string;
  caption?: string;
}

/**
 * Public work catalog metadata.
 * Intentionally omits `prompt` text — prompts are fetched strictly on demand via GET /api/works/[slug]/prompt.
 */
export interface WorkListItem {
  id: string;
  slug: string;
  no: number;
  date: string;
  title: string;
  displayTitle: string;
  tags: string[];
  hasPrompt: boolean;
  promptSource?: PromptSource | null;
  isVideo: boolean;
  videoUrl: string | null;
  coverUrl: string;
  coverBlurDataUrl?: string | null;
  coverWidth: number;
  coverHeight: number;
  imageCount: number;
  media: WorkMediaItem[];
  /** Original X post permalink; null when the source has no public post. */
  detailUrl: string | null;
}

export interface WorkDetailItem extends WorkListItem {
  prevSlug: string | null;
  nextSlug: string | null;
}

export interface WorkPromptResponse {
  slug: string;
  hasPrompt: boolean;
  prompt: string | null;
  promptZh: string | null;
  promptEn: string | null;
  promptSource: PromptSource | null;
  accessTier: string;
  updatedAt: string;
  dataSource: DataSourceMode;
}

export interface WorksFacets {
  all: number;
  photo: number;
  video: number;
  prompt: number;
  originalPrompts: number;
  inferredPrompts: number;
  tags: Record<string, number>;
}

export interface WorksApiResponse {
  items: WorkListItem[];
  total: number;
  filteredTotal: number;
  facets: WorksFacets;
  dataSource: DataSourceMode;
  cdnMode: CdnMode;
}

export interface HealthApiResponse {
  ok: true;
  dataSource: DataSourceMode;
  cdnMode: CdnMode;
  totalWorks: number;
}
