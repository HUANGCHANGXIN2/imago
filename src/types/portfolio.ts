/**
 * [INPUT]: 无外部模块依赖，与 scraper 产出的 data/site.json、data/works.json、data/design-spec.json 严格同构
 * [OUTPUT]: 导出 ThemeMode、LangCode、SiteData、LocaleStrings、WorksPayload、WorkItem、WorkMediaItem、DesignSpec、DriveManifest
 * [POS]: src/types 的唯一数据契约层，隔离静态 JSON 数据结构与视图组件
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export type ThemeMode = 'dark' | 'paper';
export type LangCode = 'zh' | 'en' | 'ja' | 'ko';

export interface TagLocaleEntry {
  name: string;
  line: string;
}

export interface LocaleStrings {
  nav_contact: string;
  copy: string;
  copied: string;
  open_x: string;
  orig: string;
  close: string;
  about_btn: string;
  contact_h: string;
  contact_p: string;
  contact_btn: string;
  top: string;
  top_short: string;
  theme_dark: string;
  theme_light: string;
  lang_label: string;
  works_h: string;
  works_page_p: string;
  f_all: string;
  f_prompt: string;
  f_video: string;
  no_prompt: string;
  prev: string;
  next: string;
  back_home: string;
  x_follow: string;
  email_label: string;
  empty: string;
  email_copied: string;
  copy_email: string;
  cta_support: string;
  cta_sub: string;
  tags: Record<string, TagLocaleEntry>;
  [key: string]: unknown;
}

export interface SiteData {
  siteName: string;
  brandName: string;
  brandAriaLabel?: string;
  pageTitle?: string;
  description?: string;
  canonicalUrl?: string;
  defaultTheme?: ThemeMode;
  themes?: ThemeMode[];
  defaultLang?: LangCode;
  supportedLangs?: LangCode[];
  langHtmlMap?: Record<LangCode, string>;
  langLabels?: Record<LangCode, string>;
  langShortLabels?: Record<LangCode, string>;
  tagOrder?: string[];
  social?: {
    xUrl?: string;
    xHandle?: string;
    email?: string;
  };
  copyright?: string;
  assets?: {
    brandMark?: string;
    favicon?: string;
    icon32?: string;
    icon192?: string;
    appleTouchIcon?: string;
    ogImage?: string;
  };
  fonts?: {
    selfHosted?: Array<{
      family: string;
      style: string;
      weight: string;
      publicUrl: string;
    }>;
  };
  locales: Record<LangCode, LocaleStrings>;
}

export interface WorkMediaItem {
  index: number;
  mediaType: 'image' | 'video';
  localPath: string;
  thumbPath?: string;
  remoteUrl?: string;
  remoteThumbUrl?: string;
  width?: number;
  height?: number;
  alt?: string;
  caption?: string;
}

export interface WorkItem {
  id: string;
  slug: string;
  no?: number | string;
  date?: string;
  title: string;
  displayTitle?: string;
  tags: string[];
  hasPrompt: boolean;
  prompt?: string | null;
  isVideo: boolean;
  videoUrl?: string | null;
  remoteVideoUrl?: string | null;
  detailUrl?: string | null;
  coverImage: string;
  coverWidth?: number;
  coverHeight?: number;
  imageCount: number;
  media: WorkMediaItem[];
}

export interface WorksPayload {
  schema?: number;
  updated?: string;
  crawledAt?: string;
  sourceUrl?: string;
  totalWorks: number;
  counts?: {
    photoSets: number;
    videoSets: number;
    withPrompt: number;
    totalImages: number;
    totalVideos: number;
  };
  tagOrder?: string[];
  works: WorkItem[];
}

export interface DesignSpec {
  defaultTheme?: ThemeMode;
  themes?: Record<string, { tokens: Record<string, string> }>;
  [key: string]: unknown;
}

export interface DriveManifest {
  rootFolder?: {
    name: string;
    id: string;
    url: string;
  };
  summary?: {
    totalExpected: number;
    totalUploaded: number;
    failedCount: number;
    uploadedAt: string;
  };
}

export interface PortfolioBundle {
  site: SiteData;
  worksPayload: WorksPayload;
  designSpec: DesignSpec | null;
  driveManifest: DriveManifest | null;
}
