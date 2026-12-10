/**
 * [INPUT]: 依赖 node:fs、node:path、src/lib/db.ts、src/lib/cdn.ts 与根 data/works.json、data/drive-manifest.json
 * [OUTPUT]: 导出 getHealthSummary、queryWorks、getWorkBySlug 与 getWorkPromptBySlug
 * [POS]: src/lib 的双模数据仓储，提供 Neon 瞬态重试、60s 作品列表 TTL 缓存（含并发去重）、本地 JSON 回退与零 prompt 列表泄露边界
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { getCdnMode, resolveAssetUrl } from '@/lib/cdn';
import { getNeonSql, withNeonRetry } from '@/lib/db';
import type {
  DataSourceMode,
  HealthApiResponse,
  WorkDetailItem,
  WorkListItem,
  WorkMediaItem,
  WorkPromptResponse,
  WorksApiResponse,
  WorksFacets,
} from '@/types/portfolio';

const DATA_DIR = path.join(process.cwd(), 'data');
const WORKS_CACHE_TTL_MS = 60_000;

interface RawWorkMedia {
  index: number;
  mediaType?: 'image' | 'video';
  localPath?: string;
  thumbPath?: string;
  width?: number;
  height?: number;
  alt?: string;
  caption?: string;
}

interface RawWorkRecord {
  id: string;
  slug: string;
  no?: number;
  date?: string;
  title: string;
  displayTitle?: string;
  tags?: string[];
  hasPrompt?: boolean;
  prompt?: string | null;
  isVideo?: boolean;
  videoUrl?: string | null;
  coverImage?: string;
  coverWidth?: number;
  coverHeight?: number;
  imageCount?: number;
  media?: RawWorkMedia[];
}

interface RawWorksFile {
  updated?: string;
  totalWorks?: number;
  works: RawWorkRecord[];
}

interface RawDriveManifest {
  folders?: Array<{ key?: string; name?: string; url?: string }>;
}

interface NeonWorkRow {
  slug: string;
  id: string;
  no: number;
  date: string;
  title: string;
  display_title: string;
  tags: string[];
  has_prompt: boolean;
  is_video: boolean;
  video_path: string | null;
  cover_path: string;
  cover_width: number | null;
  cover_height: number | null;
  image_count: number;
  images: RawWorkMedia[] | string;
  drive_folder_url: string | null;
  sort_order: number;
}

export interface WorksQueryOptions {
  tag?: string;
  hasPrompt?: boolean;
  isVideo?: boolean;
  q?: string;
  limit?: number;
  offset?: number;
}

interface WorksCacheEntry {
  items: WorkListItem[];
  dataSource: DataSourceMode;
  expiresAt: number;
}

let cachedRawWorks: RawWorksFile | null = null;
let cachedDriveMap: Map<string, string> | null = null;
let cachedWorksEntry: WorksCacheEntry | null = null;
let inflightWorksLoad: Promise<{
  items: WorkListItem[];
  dataSource: DataSourceMode;
}> | null = null;

function readJsonFile<T>(filename: string): T {
  const fullPath = path.join(DATA_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as T;
}

function getLocalRawWorks(): RawWorksFile {
  if (!cachedRawWorks) {
    cachedRawWorks = readJsonFile<RawWorksFile>('works.json');
  }
  return cachedRawWorks;
}

function getDriveFolderMap(): Map<string, string> {
  if (!cachedDriveMap) {
    const map = new Map<string, string>();
    const manifestPath = path.join(DATA_DIR, 'drive-manifest.json');
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(
        fs.readFileSync(manifestPath, 'utf-8')
      ) as RawDriveManifest;
      for (const folder of manifest.folders ?? []) {
        if (folder.key?.startsWith('works/') && folder.name && folder.url) {
          map.set(folder.name, folder.url);
        }
      }
    }
    cachedDriveMap = map;
  }
  return cachedDriveMap;
}

function mapMediaList(
  media: RawWorkMedia[] | undefined,
  fallbackTitle: string
): WorkMediaItem[] {
  if (!Array.isArray(media)) return [];
  return media.map((item, idx) => {
    const url = resolveAssetUrl(item.localPath || item.thumbPath);
    const thumbUrl = resolveAssetUrl(item.thumbPath || item.localPath);
    return {
      index: item.index ?? idx + 1,
      mediaType: item.mediaType === 'video' ? 'video' : 'image',
      url,
      thumbUrl,
      width: item.width,
      height: item.height,
      alt: item.alt || `${fallbackTitle} (${idx + 1})`,
      caption: item.caption || '',
    };
  });
}

function mapRawWorkToListItem(
  raw: RawWorkRecord,
  driveMap: Map<string, string>
): WorkListItem {
  const displayTitle = raw.displayTitle || raw.title;
  const media = mapMediaList(raw.media, displayTitle);
  const coverUrl = resolveAssetUrl(
    raw.coverImage || raw.media?.[0]?.thumbPath || raw.media?.[0]?.localPath
  );
  const videoUrl = raw.isVideo
    ? resolveAssetUrl(
        raw.videoUrl || raw.media?.find((m) => m.mediaType === 'video')?.localPath
      )
    : null;

  return {
    id: raw.id,
    slug: raw.slug,
    no: Number(raw.no ?? 0),
    date: raw.date ?? '',
    title: raw.title,
    displayTitle,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    hasPrompt: Boolean(raw.hasPrompt),
    isVideo: Boolean(raw.isVideo),
    videoUrl: videoUrl || null,
    coverUrl,
    coverWidth: raw.coverWidth ?? media[0]?.width ?? 900,
    coverHeight: raw.coverHeight ?? media[0]?.height ?? 1200,
    imageCount:
      raw.imageCount ?? media.filter((m) => m.mediaType === 'image').length,
    media,
    driveFolderUrl: driveMap.get(raw.slug) ?? null,
  };
}

function mapNeonRowToListItem(
  row: NeonWorkRow,
  driveMap: Map<string, string>
): WorkListItem {
  const displayTitle = row.display_title || row.title;
  const rawImages =
    typeof row.images === 'string'
      ? (JSON.parse(row.images) as RawWorkMedia[])
      : row.images;
  const media = mapMediaList(rawImages, displayTitle);

  return {
    id: row.id,
    slug: row.slug,
    no: Number(row.no ?? 0),
    date: row.date ?? '',
    title: row.title,
    displayTitle,
    tags: Array.isArray(row.tags) ? row.tags : [],
    hasPrompt: Boolean(row.has_prompt),
    isVideo: Boolean(row.is_video),
    videoUrl:
      row.is_video && row.video_path ? resolveAssetUrl(row.video_path) : null,
    coverUrl: resolveAssetUrl(row.cover_path),
    coverWidth: row.cover_width ?? media[0]?.width ?? 900,
    coverHeight: row.cover_height ?? media[0]?.height ?? 1200,
    imageCount:
      row.image_count ?? media.filter((m) => m.mediaType === 'image').length,
    media,
    driveFolderUrl: row.drive_folder_url ?? driveMap.get(row.slug) ?? null,
  };
}

function computeFacets(allItems: WorkListItem[]): WorksFacets {
  const tags: Record<string, number> = {};
  let photo = 0;
  let video = 0;
  let prompt = 0;

  for (const item of allItems) {
    if (item.isVideo) {
      video += 1;
    } else {
      photo += 1;
      if (item.hasPrompt) prompt += 1;
      for (const tag of item.tags) {
        tags[tag] = (tags[tag] ?? 0) + 1;
      }
    }
  }

  return {
    all: allItems.length,
    photo,
    video,
    prompt,
    tags,
  };
}

function applyQueryFilter(
  items: WorkListItem[],
  opts: WorksQueryOptions
): WorkListItem[] {
  let result = items;

  if (typeof opts.isVideo === 'boolean') {
    result = result.filter((item) => item.isVideo === opts.isVideo);
  }
  if (opts.hasPrompt === true) {
    result = result.filter((item) => item.hasPrompt);
  }
  if (opts.tag) {
    const targetTag = opts.tag.trim().toLowerCase();
    result = result.filter((item) => item.tags.includes(targetTag));
  }
  if (opts.q) {
    const query = opts.q.trim().toLowerCase();
    if (query) {
      result = result.filter(
        (item) =>
          item.displayTitle.toLowerCase().includes(query) ||
          item.title.toLowerCase().includes(query) ||
          item.slug.toLowerCase().includes(query) ||
          item.date.toLowerCase().includes(query) ||
          item.tags.some((t) => t.toLowerCase().includes(query))
      );
    }
  }

  return result;
}

async function loadAllWorkListItems(): Promise<{
  items: WorkListItem[];
  dataSource: DataSourceMode;
}> {
  const sql = getNeonSql();
  const expectedSource: DataSourceMode = sql ? 'neon' : 'local';
  const now = Date.now();

  if (
    cachedWorksEntry &&
    cachedWorksEntry.dataSource === expectedSource &&
    cachedWorksEntry.expiresAt > now
  ) {
    return {
      items: cachedWorksEntry.items,
      dataSource: cachedWorksEntry.dataSource,
    };
  }

  if (inflightWorksLoad) {
    return inflightWorksLoad;
  }

  const driveMap = getDriveFolderMap();

  const loadPromise = (async () => {
    if (sql) {
      const rows = (await withNeonRetry(
        () => sql`
          SELECT
            slug, id, no, date, title, display_title, tags,
            has_prompt, is_video, video_path,
            cover_path, cover_width, cover_height, image_count,
            images, drive_folder_url, sort_order
          FROM works
          ORDER BY sort_order ASC, no DESC
        `
      )) as NeonWorkRow[];

      const items = rows.map((row) => mapNeonRowToListItem(row, driveMap));
      cachedWorksEntry = {
        items,
        dataSource: 'neon',
        expiresAt: Date.now() + WORKS_CACHE_TTL_MS,
      };
      return { items, dataSource: 'neon' as const };
    }

    const rawFile = getLocalRawWorks();
    const items = rawFile.works.map((w) => mapRawWorkToListItem(w, driveMap));
    cachedWorksEntry = {
      items,
      dataSource: 'local',
      expiresAt: Date.now() + WORKS_CACHE_TTL_MS,
    };
    return { items, dataSource: 'local' as const };
  })();

  inflightWorksLoad = loadPromise;
  try {
    return await loadPromise;
  } finally {
    if (inflightWorksLoad === loadPromise) {
      inflightWorksLoad = null;
    }
  }
}

export async function getHealthSummary(): Promise<HealthApiResponse> {
  const cdnMode = getCdnMode();
  const sql = getNeonSql();
  if (sql) {
    const rows = (await withNeonRetry(
      () => sql`SELECT COUNT(*)::int AS total FROM works`
    )) as Array<{ total: number }>;
    return {
      ok: true,
      dataSource: 'neon',
      cdnMode,
      totalWorks: rows[0]?.total ?? 0,
    };
  }
  const raw = getLocalRawWorks();
  return {
    ok: true,
    dataSource: 'local',
    cdnMode,
    totalWorks: raw.works.length,
  };
}

export async function queryWorks(
  options: WorksQueryOptions = {}
): Promise<WorksApiResponse> {
  const { items: allItems, dataSource } = await loadAllWorkListItems();
  const facets = computeFacets(allItems);
  const filtered = applyQueryFilter(allItems, options);

  const offset = Math.max(0, options.offset ?? 0);
  const paged =
    typeof options.limit === 'number' && options.limit > 0
      ? filtered.slice(offset, offset + options.limit)
      : filtered.slice(offset);

  return {
    items: paged,
    total: allItems.length,
    filteredTotal: filtered.length,
    facets,
    dataSource,
    cdnMode: getCdnMode(),
  };
}

export async function getWorkBySlug(
  slug: string
): Promise<WorkDetailItem | null> {
  const { items } = await loadAllWorkListItems();
  const index = items.findIndex((item) => item.slug === slug || item.id === slug);
  if (index === -1) return null;

  const target = items[index];
  const sameKind = items.filter((item) => item.isVideo === target.isVideo);
  const kindIdx = sameKind.findIndex((item) => item.slug === target.slug);

  return {
    ...target,
    prevSlug: kindIdx > 0 ? sameKind[kindIdx - 1].slug : null,
    nextSlug:
      kindIdx >= 0 && kindIdx < sameKind.length - 1
        ? sameKind[kindIdx + 1].slug
        : null,
  };
}

export async function getWorkPromptBySlug(
  slug: string
): Promise<WorkPromptResponse | null> {
  const sql = getNeonSql();

  if (sql) {
    const rows = (await withNeonRetry(
      () => sql`
        SELECT
          w.slug,
          w.has_prompt,
          p.prompt_text,
          COALESCE(p.access_tier, 'public') AS access_tier,
          COALESCE(p.updated_at, w.updated_at) AS updated_at
        FROM works w
        LEFT JOIN work_prompts p ON p.work_slug = w.slug
        WHERE w.slug = ${slug} OR w.id = ${slug}
        LIMIT 1
      `
    )) as Array<{
      slug: string;
      has_prompt: boolean;
      prompt_text: string | null;
      access_tier: string;
      updated_at: string | Date;
    }>;

    const row = rows[0];
    if (!row) return null;

    return {
      slug: row.slug,
      hasPrompt: Boolean(row.has_prompt && row.prompt_text),
      prompt: row.has_prompt && row.prompt_text ? row.prompt_text : null,
      accessTier: row.access_tier || 'public',
      updatedAt:
        row.updated_at instanceof Date
          ? row.updated_at.toISOString()
          : String(row.updated_at ?? new Date().toISOString()),
      dataSource: 'neon',
    };
  }

  const rawFile = getLocalRawWorks();
  const work = rawFile.works.find((w) => w.slug === slug || w.id === slug);
  if (!work) return null;

  return {
    slug: work.slug,
    hasPrompt: Boolean(work.hasPrompt && work.prompt),
    prompt: work.hasPrompt && work.prompt ? work.prompt : null,
    accessTier: 'public',
    updatedAt: rawFile.updated ?? new Date().toISOString(),
    dataSource: 'local',
  };
}
