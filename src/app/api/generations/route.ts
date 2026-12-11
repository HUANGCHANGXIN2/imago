/**
 * [INPUT]: 依赖 next/server、src/lib/ai/job-runner.ts、src/lib/ai/models.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 GET/POST /api/generations 路由处理器，提供任务列表同步与异步图片/视频生成提交
 * [POS]: src/app/api/generations 的核心生成工作台集合接口
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextResponse } from 'next/server';
import {
  listSyncedGenerationJobs,
  submitGenerationJob,
} from '@/lib/ai/job-runner';
import {
  IMAGE_ASPECT_RATIOS,
  VIDEO_ASPECT_RATIOS,
  resolveProviderCapabilities,
} from '@/lib/ai/models';
import type {
  AspectRatio,
  GenerationMediaType,
  GenerationParams,
} from '@/types/studio';

export const dynamic = 'force-dynamic';

function sanitizeUrlList(raw: unknown, max = 3): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((u) => u.trim())
    .filter((u) => u.startsWith('/') || /^https?:\/\//i.test(u))
    .slice(0, max);
}

function sanitizeOptionalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limitParam = Number(searchParams.get('limit') || '36');
    const limit = Number.isFinite(limitParam) ? limitParam : 36;

    const jobs = await listSyncedGenerationJobs(limit);
    const capabilities = resolveProviderCapabilities();

    return NextResponse.json(
      { jobs, capabilities },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Failed to list generation jobs',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      mediaType?: unknown;
      model?: unknown;
      promptRaw?: unknown;
      promptOptimized?: unknown;
      params?: Record<string, unknown>;
      parentJobId?: unknown;
    };

    const mediaType: GenerationMediaType =
      body.mediaType === 'video' ? 'video' : 'image';
    const promptRaw =
      typeof body.promptRaw === 'string' ? body.promptRaw.trim() : '';
    const promptOptimized =
      typeof body.promptOptimized === 'string' && body.promptOptimized.trim()
        ? body.promptOptimized.trim()
        : null;

    if (!promptRaw && !promptOptimized) {
      return NextResponse.json(
        { error: 'Prompt is required to start generation' },
        { status: 400 }
      );
    }

    const rawParams =
      body.params && typeof body.params === 'object' ? body.params : {};
    const allowedRatios: readonly string[] =
      mediaType === 'video' ? VIDEO_ASPECT_RATIOS : IMAGE_ASPECT_RATIOS;
    const rawRatio =
      typeof rawParams.aspectRatio === 'string' ? rawParams.aspectRatio : '';
    const aspectRatio: AspectRatio = allowedRatios.includes(rawRatio)
      ? (rawRatio as AspectRatio)
      : mediaType === 'video'
        ? '16:9'
        : '3:4';

    const countNum = Number(rawParams.count ?? 1);
    const count =
      mediaType === 'video'
        ? 1
        : ([1, 2, 4].includes(countNum) ? countNum : 1);

    const durationSec: 5 | 10 = rawParams.durationSec === 10 ? 10 : 5;
    const rawResolution =
      typeof rawParams.resolution === 'string' ? rawParams.resolution : '';
    const resolution =
      mediaType === 'video'
        ? rawResolution === '1080p'
          ? '1080p'
          : '720p'
        : rawResolution === '2K'
          ? '2K'
          : '1K';

    const seedRaw =
      rawParams.seed !== undefined &&
      rawParams.seed !== null &&
      rawParams.seed !== ''
        ? Number(rawParams.seed)
        : null;
    const seed =
      seedRaw !== null && Number.isFinite(seedRaw) ? Math.floor(seedRaw) : null;

    const rawMotion =
      typeof rawParams.cameraMotion === 'string'
        ? rawParams.cameraMotion
        : 'auto';
    const cameraMotion = (
      ['auto', 'static', 'push-in', 'orbit', 'pan'] as const
    ).includes(rawMotion as 'auto')
      ? (rawMotion as GenerationParams['cameraMotion'])
      : 'auto';

    const params: GenerationParams = {
      aspectRatio,
      count,
      durationSec: mediaType === 'video' ? durationSec : undefined,
      resolution,
      seed,
      negativePrompt:
        typeof rawParams.negativePrompt === 'string' &&
        rawParams.negativePrompt.trim()
          ? rawParams.negativePrompt.trim().slice(0, 1000)
          : undefined,
      cameraMotion: mediaType === 'video' ? cameraMotion : undefined,
      withAudio: mediaType === 'video' ? Boolean(rawParams.withAudio) : undefined,
      referenceUrls:
        mediaType === 'image' ? sanitizeUrlList(rawParams.referenceUrls, 3) : [],
      firstFrameUrl:
        mediaType === 'video'
          ? sanitizeOptionalUrl(rawParams.firstFrameUrl)
          : null,
      lastFrameUrl:
        mediaType === 'video'
          ? sanitizeOptionalUrl(rawParams.lastFrameUrl)
          : null,
      sourceWorkSlug:
        typeof rawParams.sourceWorkSlug === 'string' &&
        rawParams.sourceWorkSlug.trim()
          ? rawParams.sourceWorkSlug.trim()
          : null,
    };

    const job = await submitGenerationJob({
      mediaType,
      model: typeof body.model === 'string' ? body.model : undefined,
      promptRaw: promptRaw || promptOptimized || '',
      promptOptimized,
      params,
      parentJobId:
        typeof body.parentJobId === 'string' && body.parentJobId.trim()
          ? body.parentJobId.trim()
          : null,
    });

    return NextResponse.json(
      { job, capabilities: resolveProviderCapabilities() },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Failed to submit generation job',
      },
      { status: 500 }
    );
  }
}
