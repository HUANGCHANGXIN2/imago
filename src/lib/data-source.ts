/**
 * [INPUT]: 依赖 node:fs、node:path、src/lib/db.ts、src/lib/cdn.ts 与根 data/works.json、data/lqip-manifest.json
 * [OUTPUT]: 导出 getHealthSummary、queryWorks、getWorkBySlug 与 getWorkPromptBySlug（双语提示词契约）
 * [POS]: src/lib 的双模数据仓储，提供 Neon 瞬态重试、60s 作品列表 TTL 缓存（含并发去重与未迁移列降级兼容）、本地 JSON 回退与零 prompt 正文列表泄露边界
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { getCdnMode, resolveAssetUrl } from '@/lib/cdn';
import { getNeonSql, withNeonRetry } from '@/lib/db';
import type {
  DataSourceMode,
  HealthApiResponse,
  PromptSource,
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
  promptZh?: string | null;
  promptEn?: string | null;
  promptSource?: PromptSource | null;
  isVideo?: boolean;
  videoUrl?: string | null;
  detailUrl?: string | null;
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
  detail_url?: string | null;
  cover_path: string;
  cover_width: number | null;
  cover_height: number | null;
  image_count: number;
  images: RawWorkMedia[] | string;
  sort_order: number;
  prompt_source?: string | null;
}

interface NeonPromptRow {
  slug: string;
  has_prompt: boolean;
  prompt_text: string | null;
  prompt_zh?: string | null;
  prompt_en?: string | null;
  prompt_source?: string | null;
  access_tier: string;
  updated_at: string | Date;
}

interface ResolvedPromptFields {
  hasPrompt: boolean;
  prompt: string | null;
  promptZh: string | null;
  promptEn: string | null;
  promptSource: PromptSource | null;
}

export interface WorksQueryOptions {
  tag?: string;
  hasPrompt?: boolean;
  promptSource?: PromptSource;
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
let cachedRawWorksMtimeMs: number | null = null;
let cachedLocalWorksBySlug: Map<string, RawWorkRecord> | null = null;
let cachedLqipMap: Map<string, string> | null = null;
let cachedLqipMtimeMs: number | null = null;
let cachedWorksEntry: WorksCacheEntry | null = null;
let inflightWorksLoad: Promise<{
  items: WorkListItem[];
  dataSource: DataSourceMode;
}> | null = null;

function normalizeNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizePromptSource(value: unknown): PromptSource | null {
  if (value === 'original' || value === 'inferred') {
    return value;
  }
  return null;
}

function resolvePromptFields(input: {
  prompt?: unknown;
  promptZh?: unknown;
  promptEn?: unknown;
  promptSource?: unknown;
}): ResolvedPromptFields {
  const promptZh = normalizeNonEmptyString(input.promptZh);
  const promptEn = normalizeNonEmptyString(input.promptEn);
  const legacyPrompt = normalizeNonEmptyString(input.prompt);
  const prompt = promptZh ?? promptEn ?? legacyPrompt ?? null;
  const hasPrompt = Boolean(prompt);
  const promptSource: PromptSource | null = hasPrompt
    ? (normalizePromptSource(input.promptSource) ?? 'original')
    : null;

  return {
    hasPrompt,
    prompt,
    promptZh,
    promptEn,
    promptSource,
  };
}

function isMissingPromptColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; message?: unknown; cause?: unknown };
  if (err.code === '42703') return true;
  const msg = typeof err.message === 'string' ? err.message.toLowerCase() : '';
  if (
    msg.includes('does not exist') &&
    (msg.includes('prompt_zh') ||
      msg.includes('prompt_en') ||
      msg.includes('prompt_source'))
  ) {
    return true;
  }
  if (err.cause && err.cause !== error) {
    return isMissingPromptColumnError(err.cause);
  }
  return false;
}

function getLocalRawWorks(): RawWorksFile {
  const fullPath = path.join(DATA_DIR, 'works.json');
  const mtimeMs = fs.statSync(fullPath).mtimeMs;
  if (!cachedRawWorks || cachedRawWorksMtimeMs !== mtimeMs) {
    cachedRawWorks = JSON.parse(
      fs.readFileSync(fullPath, 'utf-8')
    ) as RawWorksFile;
    cachedRawWorksMtimeMs = mtimeMs;
    const bySlug = new Map<string, RawWorkRecord>();
    for (const work of cachedRawWorks.works) {
      bySlug.set(work.slug, work);
    }
    cachedLocalWorksBySlug = bySlug;
    cachedWorksEntry = null;
  }
  return cachedRawWorks;
}

function tryGetLocalWorksBySlug(): Map<string, RawWorkRecord> {
  try {
    getLocalRawWorks();
    return cachedLocalWorksBySlug ?? new Map();
  } catch {
    return new Map();
  }
}

function getLqipMap(): Map<string, string> {
  const fullPath = path.join(DATA_DIR, 'lqip-manifest.json');
  try {
    if (!fs.existsSync(fullPath)) return new Map();
    const mtimeMs = fs.statSync(fullPath).mtimeMs;
    if (!cachedLqipMap || cachedLqipMtimeMs !== mtimeMs) {
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as {
        items?: Record<string, string>;
      };
      const map = new Map<string, string>();
      if (parsed.items && typeof parsed.items === 'object') {
        for (const [slug, uri] of Object.entries(parsed.items)) {
          if (typeof uri === 'string' && uri.startsWith('data:image/')) {
            map.set(slug, uri);
          }
        }
      }
      cachedLqipMap = map;
      cachedLqipMtimeMs = mtimeMs;
    }
    return cachedLqipMap;
  } catch {
    return new Map();
  }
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
  lqipMap: Map<string, string>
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
  const resolvedPrompt = resolvePromptFields({
    prompt: raw.prompt,
    promptZh: raw.promptZh,
    promptEn: raw.promptEn,
    promptSource: raw.promptSource,
  });

  return {
    id: raw.id,
    slug: raw.slug,
    no: Number(raw.no ?? 0),
    date: raw.date ?? '',
    title: raw.title,
    displayTitle,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    hasPrompt: Boolean(raw.hasPrompt || resolvedPrompt.hasPrompt),
    promptSource: resolvedPrompt.promptSource,
    isVideo: Boolean(raw.isVideo),
    videoUrl: videoUrl || null,
    coverUrl,
    coverBlurDataUrl: lqipMap.get(raw.slug) ?? null,
    coverWidth: raw.coverWidth ?? media[0]?.width ?? 900,
    coverHeight: raw.coverHeight ?? media[0]?.height ?? 1200,
    imageCount:
      raw.imageCount ?? media.filter((m) => m.mediaType === 'image').length,
    media,
    detailUrl: normalizeNonEmptyString(raw.detailUrl),
  };
}

function mapNeonRowToListItem(
  row: NeonWorkRow,
  lqipMap: Map<string, string>,
  localWork?: RawWorkRecord
): WorkListItem {
  const displayTitle = row.display_title || row.title;
  const rawImages =
    typeof row.images === 'string'
      ? (JSON.parse(row.images) as RawWorkMedia[])
      : row.images;
  const media = mapMediaList(rawImages, displayTitle);
  const localPrompt = localWork
    ? resolvePromptFields({
        prompt: localWork.prompt,
        promptZh: localWork.promptZh,
        promptEn: localWork.promptEn,
        promptSource: localWork.promptSource,
      })
    : null;
  const hasPrompt = Boolean(row.has_prompt || localPrompt?.hasPrompt);
  const promptSource: PromptSource | null = hasPrompt
    ? (normalizePromptSource(row.prompt_source) ??
      localPrompt?.promptSource ??
      'original')
    : null;

  return {
    id: row.id,
    slug: row.slug,
    no: Number(row.no ?? 0),
    date: row.date ?? '',
    title: row.title,
    displayTitle,
    tags: Array.isArray(row.tags) ? row.tags : [],
    hasPrompt,
    promptSource,
    isVideo: Boolean(row.is_video),
    videoUrl:
      row.is_video && row.video_path ? resolveAssetUrl(row.video_path) : null,
    coverUrl: resolveAssetUrl(row.cover_path),
    coverBlurDataUrl: lqipMap.get(row.slug) ?? null,
    coverWidth: row.cover_width ?? media[0]?.width ?? 900,
    coverHeight: row.cover_height ?? media[0]?.height ?? 1200,
    imageCount:
      row.image_count ?? media.filter((m) => m.mediaType === 'image').length,
    media,
    detailUrl:
      normalizeNonEmptyString(row.detail_url) ??
      normalizeNonEmptyString(localWork?.detailUrl),
  };
}

function computeFacets(allItems: WorkListItem[]): WorksFacets {
  const tags: Record<string, number> = {};
  let photo = 0;
  let video = 0;
  let prompt = 0;
  let originalPrompts = 0;
  let inferredPrompts = 0;

  for (const item of allItems) {
    if (item.hasPrompt) {
      prompt += 1;
      if (item.promptSource === 'inferred') {
        inferredPrompts += 1;
      } else {
        originalPrompts += 1;
      }
    }
    if (item.isVideo) {
      video += 1;
    } else {
      photo += 1;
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
    originalPrompts,
    inferredPrompts,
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
  if (opts.promptSource === 'original' || opts.promptSource === 'inferred') {
    result = result.filter(
      (item) => item.hasPrompt && item.promptSource === opts.promptSource
    );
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
  const localWorksBySlug = tryGetLocalWorksBySlug();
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

  const lqipMap = getLqipMap();

  const loadPromise = (async () => {
    if (sql) {
      let rows: NeonWorkRow[];
      try {
        rows = (await withNeonRetry(
          () => sql`
            SELECT
              w.slug, w.id, w.no, w.date, w.title, w.display_title, w.tags,
              w.has_prompt, w.is_video, w.video_path, w.detail_url,
              w.cover_path, w.cover_width, w.cover_height, w.image_count,
              w.images, w.sort_order,
              p.prompt_source
            FROM works w
            LEFT JOIN work_prompts p ON p.work_slug = w.slug
            ORDER BY w.sort_order ASC, w.no DESC
          `
        )) as NeonWorkRow[];
      } catch (error) {
        if (!isMissingPromptColumnError(error)) throw error;
        rows = (await withNeonRetry(
          () => sql`
            SELECT
              slug, id, no, date, title, display_title, tags,
              has_prompt, is_video, video_path, detail_url,
              cover_path, cover_width, cover_height, image_count,
              images, sort_order
            FROM works
            ORDER BY sort_order ASC, no DESC
          `
        )) as NeonWorkRow[];
      }

      const items = rows.map((row) =>
        mapNeonRowToListItem(row, lqipMap, localWorksBySlug.get(row.slug))
      );
      cachedWorksEntry = {
        items,
        dataSource: 'neon',
        expiresAt: Date.now() + WORKS_CACHE_TTL_MS,
      };
      return { items, dataSource: 'neon' as const };
    }

    const rawFile = getLocalRawWorks();
    const items = rawFile.works.map((w) => mapRawWorkToListItem(w, lqipMap));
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
    let rows: NeonPromptRow[];
    try {
      rows = (await withNeonRetry(
        () => sql`
          SELECT
            w.slug,
            w.has_prompt,
            p.prompt_text,
            p.prompt_zh,
            p.prompt_en,
            p.prompt_source,
            COALESCE(p.access_tier, 'public') AS access_tier,
            COALESCE(p.updated_at, w.updated_at) AS updated_at
          FROM works w
          LEFT JOIN work_prompts p ON p.work_slug = w.slug
          WHERE w.slug = ${slug} OR w.id = ${slug}
          LIMIT 1
        `
      )) as NeonPromptRow[];
    } catch (error) {
      if (!isMissingPromptColumnError(error)) throw error;
      rows = (await withNeonRetry(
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
      )) as NeonPromptRow[];
    }

    const row = rows[0];
    if (!row) return null;

    const neonResolved = resolvePromptFields({
      prompt: row.has_prompt ? row.prompt_text : null,
      promptZh: row.prompt_zh,
      promptEn: row.prompt_en,
      promptSource: row.prompt_source,
    });

    // If Neon has not been migrated/seeded with bilingual fields yet, gracefully enrich from local works.json.
    const needsLocalBilingualFallback =
      !neonResolved.promptZh && !neonResolved.promptEn;
    const localWork = needsLocalBilingualFallback
      ? tryGetLocalWorksBySlug().get(row.slug)
      : undefined;
    const localResolved = localWork
      ? resolvePromptFields({
          prompt: localWork.prompt,
          promptZh: localWork.promptZh,
          promptEn: localWork.promptEn,
          promptSource: localWork.promptSource,
        })
      : null;

    const finalResolved =
      localResolved && (localResolved.promptZh || localResolved.promptEn)
        ? {
            hasPrompt: true,
            prompt:
              localResolved.promptZh ??
              localResolved.promptEn ??
              neonResolved.prompt ??
              localResolved.prompt,
            promptZh: localResolved.promptZh,
            promptEn: localResolved.promptEn,
            promptSource: localResolved.promptSource ?? neonResolved.promptSource,
          }
        : neonResolved;

    return {
      slug: row.slug,
      hasPrompt: finalResolved.hasPrompt,
      prompt: finalResolved.prompt,
      promptZh: finalResolved.promptZh,
      promptEn: finalResolved.promptEn,
      promptSource: finalResolved.promptSource,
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

  const resolved = resolvePromptFields({
    prompt: work.prompt,
    promptZh: work.promptZh,
    promptEn: work.promptEn,
    promptSource: work.promptSource,
  });

  return {
    slug: work.slug,
    hasPrompt: resolved.hasPrompt,
    prompt: resolved.prompt,
    promptZh: resolved.promptZh,
    promptEn: resolved.promptEn,
    promptSource: resolved.promptSource,
    accessTier: 'public',
    updatedAt: rawFile.updated ?? new Date().toISOString(),
    dataSource: 'local',
  };
}
