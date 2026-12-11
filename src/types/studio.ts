/**
 * [INPUT]: 无外部模块依赖，定义 IMAGO 首页工作台前后端共享的生图、生视频与提示词优化领域契约
 * [OUTPUT]: 导出 GenerationMediaType、GenerationStatus、AiProviderId、PromptStylePreset、StudioModelOption、GenerationParams、GeneratedAsset、GenerationJob、PromptOptimizeResult、StudioDraftSeed、ProviderCapabilities 等类型
 * [POS]: src/types 的工作台契约层，与 portfolio.ts 并列隔离只读画廊与异步创作引擎
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export type GenerationMediaType = 'image' | 'video';

export type GenerationStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export type AiProviderId =
  | 'sandbox'
  | 'openai-compatible'
  | 'gemini'
  | 'fal'
  | 'volcengine';

export type PromptStylePreset =
  | 'editorial'
  | 'film'
  | 'cinematic'
  | 'minimal'
  | 'motion';

export type ImageAspectRatio = '3:4' | '4:5' | '1:1' | '16:9' | '9:16';
export type VideoAspectRatio = '16:9' | '9:16' | '1:1';
export type AspectRatio = ImageAspectRatio | VideoAspectRatio;

export interface StudioModelOption {
  id: string;
  label: string;
  vendor: string;
  mediaType: GenerationMediaType;
  preferredProviders: AiProviderId[];
  badge: string;
  etaLabel: string;
}

export interface GenerationParams {
  aspectRatio: AspectRatio;
  count?: number;
  durationSec?: 5 | 10;
  resolution?: '1K' | '2K' | '720p' | '1080p';
  seed?: number | null;
  negativePrompt?: string;
  cameraMotion?: 'auto' | 'static' | 'push-in' | 'orbit' | 'pan';
  withAudio?: boolean;
  referenceUrls?: string[];
  firstFrameUrl?: string | null;
  lastFrameUrl?: string | null;
  sourceWorkSlug?: string | null;
}

export interface GeneratedAsset {
  url: string;
  mediaType: GenerationMediaType;
  width: number;
  height: number;
  posterUrl?: string | null;
  mimeType?: string;
  storageKey?: string;
}

export interface GenerationJob {
  id: string;
  mediaType: GenerationMediaType;
  provider: AiProviderId;
  model: string;
  promptRaw: string;
  promptOptimized: string | null;
  params: GenerationParams;
  status: GenerationStatus;
  progress: number;
  externalTaskId: string | null;
  outputAssets: GeneratedAsset[];
  errorMessage: string | null;
  parentJobId: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface PromptOptimizeRequest {
  prompt: string;
  mediaType: GenerationMediaType;
  stylePreset: PromptStylePreset;
  sourceWorkSlug?: string | null;
}

export interface PromptOptimizeResult {
  revisionId: string;
  mediaType: GenerationMediaType;
  stylePreset: PromptStylePreset;
  provider: AiProviderId;
  model: string;
  promptRaw: string;
  promptZh: string;
  promptEn: string;
  rationale: string;
  createdAt: string;
}

export interface StudioDraftSeed {
  nonce: number;
  mediaType: GenerationMediaType;
  prompt: string;
  aspectRatio?: AspectRatio;
  referenceUrls?: string[];
  firstFrameUrl?: string | null;
  lastFrameUrl?: string | null;
  sourceWorkSlug?: string | null;
  parentJobId?: string | null;
}

export interface ProviderCapabilities {
  llm: AiProviderId;
  image: AiProviderId;
  video: AiProviderId;
  storage: 'r2' | 'local';
  database: 'neon' | 'local';
}

export interface GenerationsListResponse {
  jobs: GenerationJob[];
  capabilities: ProviderCapabilities;
}
