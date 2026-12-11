/**
 * [INPUT]: 依赖 src/lib/ai/models.ts、src/lib/data-source.ts、src/lib/r2-storage.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 executeProviderGeneration 与 pollExternalProviderTask（统一封装 OpenAI 兼容、Gemini、fal.ai、火山方舟与语义匹配沙箱引擎）
 * [POS]: src/lib/ai 的多供应商生图/生视频适配器集合，所有上游临时资产经 R2 持久化后返回
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { getDimensionsForAspectRatio } from '@/lib/ai/models';
import { queryWorks } from '@/lib/data-source';
import { persistRemoteMediaToStorage } from '@/lib/r2-storage';
import type {
  AiProviderId,
  GeneratedAsset,
  GenerationJob,
} from '@/types/studio';

export interface ProviderExecutionOutcome {
  status: 'running' | 'succeeded' | 'failed';
  progress: number;
  externalTaskId?: string | null;
  outputAssets?: GeneratedAsset[];
  errorMessage?: string | null;
}

const KEYWORD_TAG_HINTS: Array<{ tag: string; pattern: RegExp }> = [
  { tag: 'rain', pattern: /(雨|rain|wet|umbrella|雨夜|雨天)/i },
  { tag: 'film', pattern: /(胶片|复古|film|vintage|35mm|portra|grain|颗粒)/i },
  { tag: 'indoor', pattern: /(室内|居家|深夜|窗|咖啡|indoor|window|night|room)/i },
  { tag: 'wafu', pattern: /(和风|日系|京都|浴衣|和服|japanese|tokyo|kyoto)/i },
  { tag: 'guofeng', pattern: /(国风|汉服|新中式|水墨|旗袍|chinese|hanfu)/i },
  { tag: 'seaside', pattern: /(海边|沙滩|海浪|海岸|sea|ocean|beach|coast)/i },
  { tag: 'fashion', pattern: /(时装|大片|时尚|杂志|高定|editorial|fashion|vogue|studio)/i },
  { tag: 'daily', pattern: /(街拍|日常|街道|城市|street|candid|daily|urban)/i },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Built-in deterministic sandbox assets: selects real high-res visuals from
 * IMAGO's curated archive matching prompt semantics so lightbox, 1:1 viewer,
 * video playback, and image-to-video flows are 100% verifiable without API keys.
 */
export async function buildSandboxAssets(
  job: GenerationJob
): Promise<GeneratedAsset[]> {
  const { items } = await queryWorks({
    isVideo: job.mediaType === 'video',
  });
  const pool = items.filter((w) =>
    job.mediaType === 'video' ? Boolean(w.videoUrl) : Boolean(w.coverUrl)
  );
  if (!pool.length) return [];

  const promptText = `${job.promptOptimized || ''} ${job.promptRaw}`;
  const matchedTags = KEYWORD_TAG_HINTS.filter((h) => h.pattern.test(promptText)).map(
    (h) => h.tag
  );

  // If user remixed a work, prioritize visually adjacent works (excluding exact duplicate if possible)
  const taggedPool = matchedTags.length
    ? pool.filter((w) => w.tags.some((t) => matchedTags.includes(t)))
    : [];
  const candidates = taggedPool.length > 0 ? taggedPool : pool;

  const count =
    job.mediaType === 'video'
      ? 1
      : Math.max(1, Math.min(4, Number(job.params.count ?? 1)));
  const seed = hashSeed(`${job.id}:${promptText}`);
  const { width, height } = getDimensionsForAspectRatio(
    job.params.aspectRatio,
    job.params.resolution
  );

  const selected: GeneratedAsset[] = [];
  for (let i = 0; i < count; i += 1) {
    const work = candidates[(seed + i * 7) % candidates.length];
    if (job.mediaType === 'video') {
      selected.push({
        url: work.videoUrl || work.coverUrl,
        posterUrl: work.coverUrl,
        mediaType: 'video',
        width: work.coverWidth || width,
        height: work.coverHeight || height,
        mimeType: 'video/mp4',
      });
    } else {
      const mediaItem = work.media[i % Math.max(1, work.media.length)];
      selected.push({
        url: mediaItem?.url || work.coverUrl,
        mediaType: 'image',
        width: mediaItem?.width || work.coverWidth || width,
        height: mediaItem?.height || work.coverHeight || height,
        mimeType: 'image/jpeg',
      });
    }
  }
  return selected;
}

async function generateOpenAiCompatibleImage(
  job: GenerationJob
): Promise<ProviderExecutionOutcome> {
  const apiKey =
    process.env.IMAGO_IMAGE_API_KEY?.trim() || process.env.OPENAI_API_KEY!.trim();
  const baseUrl =
    process.env.IMAGO_IMAGE_BASE_URL?.trim() ||
    process.env.OPENAI_BASE_URL?.trim() ||
    'https://api.openai.com/v1';
  const model = process.env.IMAGO_IMAGE_MODEL?.trim() || 'gpt-image-1';
  const { width, height } = getDimensionsForAspectRatio(
    job.params.aspectRatio,
    job.params.resolution
  );
  const count = Math.max(1, Math.min(4, Number(job.params.count ?? 1)));
  const size =
    job.params.aspectRatio === '16:9'
      ? '1536x1024'
      : job.params.aspectRatio === '1:1'
        ? '1024x1024'
        : '1024x1536';

  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      prompt: job.promptOptimized || job.promptRaw,
      n: count,
      size,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`OpenAI-compatible image API ${res.status}: ${text.slice(0, 180)}`);
  }

  const payload = (await res.json()) as {
    data?: Array<{ url?: string; b64_json?: string }>;
  };

  const assets: GeneratedAsset[] = [];
  for (const item of payload.data ?? []) {
    const sourceUrl = item.b64_json
      ? `data:image/png;base64,${item.b64_json}`
      : item.url;
    if (!sourceUrl) continue;
    const stored = await persistRemoteMediaToStorage({
      sourceUrl,
      folder: 'generated/images',
      fallbackContentType: 'image/png',
    });
    assets.push({
      url: stored.url,
      mediaType: 'image',
      width,
      height,
      mimeType: stored.contentType,
      storageKey: stored.storageKey,
    });
  }

  if (!assets.length) {
    throw new Error('Provider returned zero images');
  }

  return { status: 'succeeded', progress: 100, outputAssets: assets };
}

async function generateGeminiImage(
  job: GenerationJob
): Promise<ProviderExecutionOutcome> {
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || 'imagen-3.0-generate-002';
  const count = Math.max(1, Math.min(4, Number(job.params.count ?? 1)));
  const { width, height } = getDimensionsForAspectRatio(
    job.params.aspectRatio,
    job.params.resolution
  );

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:predict?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instances: [{ prompt: job.promptOptimized || job.promptRaw }],
      parameters: {
        sampleCount: count,
        aspectRatio: job.params.aspectRatio,
      },
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Gemini Imagen API ${res.status}: ${text.slice(0, 180)}`);
  }

  const payload = (await res.json()) as {
    predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
  };

  const assets: GeneratedAsset[] = [];
  for (const pred of payload.predictions ?? []) {
    if (!pred.bytesBase64Encoded) continue;
    const mime = pred.mimeType || 'image/png';
    const stored = await persistRemoteMediaToStorage({
      sourceUrl: `data:${mime};base64,${pred.bytesBase64Encoded}`,
      folder: 'generated/images',
      fallbackContentType: mime,
    });
    assets.push({
      url: stored.url,
      mediaType: 'image',
      width,
      height,
      mimeType: stored.contentType,
      storageKey: stored.storageKey,
    });
  }

  if (!assets.length) {
    throw new Error('Gemini Imagen returned zero predictions');
  }
  return { status: 'succeeded', progress: 100, outputAssets: assets };
}

async function generateFalMedia(
  job: GenerationJob
): Promise<ProviderExecutionOutcome> {
  const apiKey = process.env.FAL_KEY!.trim();
  const { width, height } = getDimensionsForAspectRatio(
    job.params.aspectRatio,
    job.params.resolution
  );

  if (job.mediaType === 'image') {
    const model = process.env.FAL_IMAGE_MODEL?.trim() || 'fal-ai/flux-pro/v1.1';
    const count = Math.max(1, Math.min(4, Number(job.params.count ?? 1)));
    const res = await fetch(`https://fal.run/${model}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Key ${apiKey}`,
      },
      body: JSON.stringify({
        prompt: job.promptOptimized || job.promptRaw,
        image_size: { width, height },
        num_images: count,
        ...(job.params.seed ? { seed: job.params.seed } : {}),
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`fal.ai image error ${res.status}: ${text.slice(0, 180)}`);
    }
    const data = (await res.json()) as {
      images?: Array<{ url?: string; width?: number; height?: number }>;
    };
    const assets: GeneratedAsset[] = [];
    for (const img of data.images ?? []) {
      if (!img.url) continue;
      const stored = await persistRemoteMediaToStorage({
        sourceUrl: img.url,
        folder: 'generated/images',
        fallbackContentType: 'image/jpeg',
      });
      assets.push({
        url: stored.url,
        mediaType: 'image',
        width: img.width || width,
        height: img.height || height,
        mimeType: stored.contentType,
        storageKey: stored.storageKey,
      });
    }
    if (!assets.length) throw new Error('fal.ai returned zero images');
    return { status: 'succeeded', progress: 100, outputAssets: assets };
  }

  // Video: submit to fal.ai async queue and return externalTaskId
  const hasFirstFrame = Boolean(job.params.firstFrameUrl);
  const model = hasFirstFrame
    ? process.env.FAL_I2V_MODEL?.trim() ||
      'fal-ai/kling-video/v2/master/image-to-video'
    : process.env.FAL_VIDEO_MODEL?.trim() ||
      'fal-ai/kling-video/v2/master/text-to-video';

  const res = await fetch(`https://queue.fal.run/${model}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Key ${apiKey}`,
    },
    body: JSON.stringify({
      prompt: job.promptOptimized || job.promptRaw,
      duration: String(job.params.durationSec ?? 5),
      aspect_ratio: job.params.aspectRatio,
      ...(hasFirstFrame ? { image_url: job.params.firstFrameUrl } : {}),
      ...(job.params.lastFrameUrl ? { tail_image_url: job.params.lastFrameUrl } : {}),
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`fal.ai video queue error ${res.status}: ${text.slice(0, 180)}`);
  }
  const queued = (await res.json()) as {
    request_id?: string;
    status_url?: string;
    response_url?: string;
  };
  if (!queued.request_id) {
    throw new Error('fal.ai did not return request_id');
  }
  return {
    status: 'running',
    progress: 15,
    externalTaskId: JSON.stringify({
      provider: 'fal',
      model,
      requestId: queued.request_id,
      statusUrl: queued.status_url,
      responseUrl: queued.response_url,
    }),
  };
}

async function generateVolcengineMedia(
  job: GenerationJob
): Promise<ProviderExecutionOutcome> {
  const apiKey = process.env.VOLC_ARK_API_KEY!.trim();
  const baseUrl = (
    process.env.VOLC_ARK_BASE_URL?.trim() ||
    'https://ark.cn-beijing.volces.com/api/v3'
  ).replace(/\/+$/, '');
  const { width, height } = getDimensionsForAspectRatio(
    job.params.aspectRatio,
    job.params.resolution
  );

  if (job.mediaType === 'image') {
    const model =
      process.env.VOLC_ARK_IMAGE_MODEL?.trim() || 'doubao-seedream-3-0-t2i-250415';
    const res = await fetch(`${baseUrl}/images/generations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        prompt: job.promptOptimized || job.promptRaw,
        size: `${width}x${height}`,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Volcengine Ark image error ${res.status}: ${text.slice(0, 180)}`);
    }
    const payload = (await res.json()) as { data?: Array<{ url?: string }> };
    const assets: GeneratedAsset[] = [];
    for (const item of payload.data ?? []) {
      if (!item.url) continue;
      const stored = await persistRemoteMediaToStorage({
        sourceUrl: item.url,
        folder: 'generated/images',
        fallbackContentType: 'image/jpeg',
      });
      assets.push({
        url: stored.url,
        mediaType: 'image',
        width,
        height,
        mimeType: stored.contentType,
        storageKey: stored.storageKey,
      });
    }
    if (!assets.length) throw new Error('Volcengine Ark returned zero images');
    return { status: 'succeeded', progress: 100, outputAssets: assets };
  }

  const model =
    process.env.VOLC_ARK_VIDEO_MODEL?.trim() || 'doubao-seedance-1-0-pro-250528';
  const content: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: `${job.promptOptimized || job.promptRaw} --ratio ${job.params.aspectRatio} --dur ${job.params.durationSec ?? 5}`,
    },
  ];
  if (job.params.firstFrameUrl) {
    content.push({
      type: 'image_url',
      image_url: { url: job.params.firstFrameUrl },
      role: 'first_frame',
    });
  }
  if (job.params.lastFrameUrl) {
    content.push({
      type: 'image_url',
      image_url: { url: job.params.lastFrameUrl },
      role: 'last_frame',
    });
  }

  const res = await fetch(`${baseUrl}/contents/generations/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, content }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Volcengine Ark video error ${res.status}: ${text.slice(0, 180)}`);
  }
  const created = (await res.json()) as { id?: string };
  if (!created.id) throw new Error('Volcengine Ark did not return task id');
  return {
    status: 'running',
    progress: 15,
    externalTaskId: JSON.stringify({
      provider: 'volcengine',
      taskId: created.id,
      baseUrl,
    }),
  };
}

export async function executeProviderGeneration(
  job: GenerationJob,
  provider: AiProviderId
): Promise<ProviderExecutionOutcome> {
  if (provider === 'sandbox') {
    return { status: 'running', progress: 18 };
  }
  if (provider === 'openai-compatible') {
    return generateOpenAiCompatibleImage(job);
  }
  if (provider === 'gemini') {
    return generateGeminiImage(job);
  }
  if (provider === 'fal') {
    return generateFalMedia(job);
  }
  if (provider === 'volcengine') {
    return generateVolcengineMedia(job);
  }
  return { status: 'running', progress: 18 };
}

export async function pollExternalProviderTask(
  job: GenerationJob
): Promise<ProviderExecutionOutcome | null> {
  if (!job.externalTaskId) return null;

  let meta: Record<string, string>;
  try {
    meta = JSON.parse(job.externalTaskId) as Record<string, string>;
  } catch {
    return null;
  }

  const { width, height } = getDimensionsForAspectRatio(
    job.params.aspectRatio,
    job.params.resolution
  );

  if (meta.provider === 'fal' && process.env.FAL_KEY?.trim()) {
    const apiKey = process.env.FAL_KEY.trim();
    const statusUrl =
      meta.statusUrl ||
      `https://queue.fal.run/${meta.model}/requests/${meta.requestId}/status`;
    const res = await fetch(statusUrl, {
      headers: { Authorization: `Key ${apiKey}` },
    });
    if (!res.ok) return null;
    const statusData = (await res.json()) as { status?: string };
    if (statusData.status === 'COMPLETED') {
      const responseUrl =
        meta.responseUrl ||
        `https://queue.fal.run/${meta.model}/requests/${meta.requestId}`;
      const resultRes = await fetch(responseUrl, {
        headers: { Authorization: `Key ${apiKey}` },
      });
      if (!resultRes.ok) {
        return {
          status: 'failed',
          progress: 0,
          errorMessage: `Failed to fetch fal.ai result (${resultRes.status})`,
        };
      }
      const resultData = (await resultRes.json()) as {
        video?: { url?: string };
      };
      const videoUrl = resultData.video?.url;
      if (!videoUrl) {
        return {
          status: 'failed',
          progress: 0,
          errorMessage: 'fal.ai completed without video URL',
        };
      }
      const stored = await persistRemoteMediaToStorage({
        sourceUrl: videoUrl,
        folder: 'generated/videos',
        fallbackContentType: 'video/mp4',
      });
      return {
        status: 'succeeded',
        progress: 100,
        outputAssets: [
          {
            url: stored.url,
            posterUrl: job.params.firstFrameUrl || null,
            mediaType: 'video',
            width,
            height,
            mimeType: stored.contentType,
            storageKey: stored.storageKey,
          },
        ],
      };
    }
    if (statusData.status === 'FAILED') {
      return {
        status: 'failed',
        progress: 0,
        errorMessage: 'fal.ai video generation failed',
      };
    }
    return {
      status: 'running',
      progress: Math.min(92, Math.max(job.progress + 12, 32)),
    };
  }

  if (meta.provider === 'volcengine' && process.env.VOLC_ARK_API_KEY?.trim()) {
    const apiKey = process.env.VOLC_ARK_API_KEY.trim();
    const res = await fetch(
      `${meta.baseUrl}/contents/generations/tasks/${meta.taskId}`,
      { headers: { Authorization: `Bearer ${apiKey}` } }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      status?: string;
      content?: { video_url?: string };
      error?: { message?: string };
    };
    if (data.status === 'succeeded' && data.content?.video_url) {
      const stored = await persistRemoteMediaToStorage({
        sourceUrl: data.content.video_url,
        folder: 'generated/videos',
        fallbackContentType: 'video/mp4',
      });
      return {
        status: 'succeeded',
        progress: 100,
        outputAssets: [
          {
            url: stored.url,
            posterUrl: job.params.firstFrameUrl || null,
            mediaType: 'video',
            width,
            height,
            mimeType: stored.contentType,
            storageKey: stored.storageKey,
          },
        ],
      };
    }
    if (data.status === 'failed' || data.status === 'cancelled') {
      return {
        status: 'failed',
        progress: 0,
        errorMessage: data.error?.message || 'Volcengine Ark video task failed',
      };
    }
    return {
      status: 'running',
      progress: Math.min(92, Math.max(job.progress + 12, 30)),
    };
  }

  return null;
}
