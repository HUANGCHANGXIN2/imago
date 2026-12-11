/**
 * [INPUT]: 依赖 src/types/studio.ts、src/lib/db.ts 与 src/lib/r2-storage.ts，读取可选多供应商环境变量
 * [OUTPUT]: 导出 IMAGE_MODELS、VIDEO_MODELS、画幅/时长/风格预设常量、getDimensionsForAspectRatio 与运行时供应商探测函数
 * [POS]: src/lib/ai 的模型目录与供应商路由真源，前后端共享模型定义并在服务端自动检测实时 Key 或沙箱模式
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type {
  AiProviderId,
  AspectRatio,
  GenerationMediaType,
  ImageAspectRatio,
  PromptStylePreset,
  ProviderCapabilities,
  StudioModelOption,
  VideoAspectRatio,
} from '@/types/studio';

export const IMAGE_MODELS: readonly StudioModelOption[] = [
  {
    id: 'flux-pro-1.1',
    label: 'FLUX 1.1 Pro',
    vendor: 'fal / OpenAI-Compat',
    mediaType: 'image',
    preferredProviders: ['fal', 'openai-compatible'],
    badge: '写实光影',
    etaLabel: '~8s',
  },
  {
    id: 'seedream-3',
    label: 'Seedream 3.0',
    vendor: 'Volcengine Ark',
    mediaType: 'image',
    preferredProviders: ['volcengine', 'openai-compatible'],
    badge: '中文理解',
    etaLabel: '~7s',
  },
  {
    id: 'imagen-3',
    label: 'Imagen 3',
    vendor: 'Google Gemini',
    mediaType: 'image',
    preferredProviders: ['gemini', 'openai-compatible'],
    badge: '高质感细节',
    etaLabel: '~9s',
  },
  {
    id: 'gpt-image-1',
    label: 'GPT Image 1',
    vendor: 'OpenAI / Gateway',
    mediaType: 'image',
    preferredProviders: ['openai-compatible'],
    badge: '构图精准',
    etaLabel: '~10s',
  },
] as const;

export const VIDEO_MODELS: readonly StudioModelOption[] = [
  {
    id: 'kling-v2',
    label: 'Kling 2.0 Master',
    vendor: 'fal.ai',
    mediaType: 'video',
    preferredProviders: ['fal', 'openai-compatible'],
    badge: '人像动态',
    etaLabel: '~45s',
  },
  {
    id: 'seedance-1',
    label: 'Seedance 1.0 Pro',
    vendor: 'Volcengine Ark',
    mediaType: 'video',
    preferredProviders: ['volcengine', 'openai-compatible'],
    badge: '首尾帧',
    etaLabel: '~40s',
  },
  {
    id: 'veo-3',
    label: 'Veo 3',
    vendor: 'Google Gemini',
    mediaType: 'video',
    preferredProviders: ['gemini', 'openai-compatible'],
    badge: '电影运镜',
    etaLabel: '~50s',
  },
] as const;

export const IMAGE_ASPECT_RATIOS: readonly ImageAspectRatio[] = [
  '3:4',
  '4:5',
  '1:1',
  '16:9',
  '9:16',
];

export const VIDEO_ASPECT_RATIOS: readonly VideoAspectRatio[] = [
  '16:9',
  '9:16',
  '1:1',
];

export const PROMPT_STYLE_PRESETS: readonly PromptStylePreset[] = [
  'editorial',
  'film',
  'cinematic',
  'minimal',
  'motion',
];

export function getModelsForMedia(
  mediaType: GenerationMediaType
): readonly StudioModelOption[] {
  return mediaType === 'video' ? VIDEO_MODELS : IMAGE_MODELS;
}

export function getDefaultModelId(mediaType: GenerationMediaType): string {
  return mediaType === 'video' ? VIDEO_MODELS[0].id : IMAGE_MODELS[0].id;
}

export function getDimensionsForAspectRatio(
  ratio: AspectRatio,
  resolution?: '1K' | '2K' | '720p' | '1080p'
): { width: number; height: number } {
  const highRes = resolution === '2K' || resolution === '1080p';
  const scale = highRes ? 1.35 : 1;
  const base: Record<AspectRatio, [number, number]> = {
    '3:4': [896, 1152],
    '4:5': [896, 1120],
    '1:1': [1024, 1024],
    '16:9': [1280, 720],
    '9:16': [720, 1280],
  };
  const [w, h] = base[ratio] ?? [896, 1152];
  return {
    width: Math.round((w * scale) / 16) * 16,
    height: Math.round((h * scale) / 16) * 16,
  };
}

export function getConfiguredProviders(): {
  openaiCompatible: boolean;
  gemini: boolean;
  fal: boolean;
  volcengine: boolean;
} {
  return {
    openaiCompatible: Boolean(
      process.env.IMAGO_LLM_API_KEY?.trim() ||
        process.env.IMAGO_IMAGE_API_KEY?.trim() ||
        process.env.OPENAI_API_KEY?.trim()
    ),
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    fal: Boolean(process.env.FAL_KEY?.trim()),
    volcengine: Boolean(process.env.VOLC_ARK_API_KEY?.trim()),
  };
}

export function pickProviderForLlm(): AiProviderId {
  if (
    process.env.IMAGO_LLM_API_KEY?.trim() ||
    process.env.OPENAI_API_KEY?.trim()
  ) {
    return 'openai-compatible';
  }
  if (process.env.GEMINI_API_KEY?.trim()) return 'gemini';
  if (process.env.VOLC_ARK_API_KEY?.trim()) return 'volcengine';
  return 'sandbox';
}

export function pickProviderForMedia(
  mediaType: GenerationMediaType,
  modelId?: string
): AiProviderId {
  const available = getConfiguredProviders();
  const model = getModelsForMedia(mediaType).find((m) => m.id === modelId);
  const candidates: AiProviderId[] = model?.preferredProviders ?? [
    'fal',
    'volcengine',
    'gemini',
    'openai-compatible',
  ];

  for (const candidate of candidates) {
    if (candidate === 'fal' && available.fal) return 'fal';
    if (candidate === 'volcengine' && available.volcengine) return 'volcengine';
    if (candidate === 'gemini' && available.gemini) return 'gemini';
    if (candidate === 'openai-compatible' && available.openaiCompatible) {
      if (
        mediaType === 'video' &&
        !process.env.IMAGO_VIDEO_API_URL?.trim() &&
        !process.env.OPENAI_VIDEO_BASE_URL?.trim()
      ) {
        continue;
      }
      return 'openai-compatible';
    }
  }

  // Fallback across any configured provider supporting this mediaType
  if (available.fal) return 'fal';
  if (available.volcengine) return 'volcengine';
  if (available.gemini && mediaType === 'image') return 'gemini';
  if (
    mediaType === 'image' &&
    (process.env.IMAGO_IMAGE_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim())
  ) {
    return 'openai-compatible';
  }

  return 'sandbox';
}

export function resolveProviderCapabilities(): ProviderCapabilities {
  const hasR2 = Boolean(
    process.env.R2_ENDPOINT?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET?.trim()
  );
  const hasNeon = Boolean(process.env.DATABASE_URL?.trim());

  return {
    llm: pickProviderForLlm(),
    image: pickProviderForMedia('image'),
    video: pickProviderForMedia('video'),
    storage: hasR2 ? 'r2' : 'local',
    database: hasNeon ? 'neon' : 'local',
  };
}
