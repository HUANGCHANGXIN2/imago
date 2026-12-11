/**
 * [INPUT]: 依赖 node:crypto、src/lib/ai/models.ts、src/lib/ai/media-providers.ts、src/lib/generation-store.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 submitGenerationJob、syncGenerationJob 与 listSyncedGenerationJobs（管理异步生图/生视频任务生命周期、上游轮询与沙箱确定性推进）
 * [POS]: src/lib/ai 的任务调度编排器，解耦短耗时图片与长耗时视频任务的提交、进度刷新与持久化
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import crypto from 'node:crypto';
import { getDefaultModelId, pickProviderForMedia } from '@/lib/ai/models';
import {
  buildSandboxAssets,
  executeProviderGeneration,
  pollExternalProviderTask,
} from '@/lib/ai/media-providers';
import {
  createGenerationJob,
  getGenerationJobById,
  listGenerationJobs,
  updateGenerationJob,
} from '@/lib/generation-store';
import type {
  GenerationJob,
  GenerationMediaType,
  GenerationParams,
} from '@/types/studio';

export interface SubmitGenerationInput {
  mediaType: GenerationMediaType;
  model?: string;
  promptRaw: string;
  promptOptimized?: string | null;
  params: GenerationParams;
  parentJobId?: string | null;
}

const SANDBOX_IMAGE_DURATION_MS = 3200;
const SANDBOX_VIDEO_DURATION_MS = 5200;

export async function submitGenerationJob(
  input: SubmitGenerationInput
): Promise<GenerationJob> {
  const now = new Date().toISOString();
  const model = input.model?.trim() || getDefaultModelId(input.mediaType);
  const provider = pickProviderForMedia(input.mediaType, model);

  const initialJob: GenerationJob = {
    id: `job_${crypto.randomBytes(6).toString('hex')}`,
    mediaType: input.mediaType,
    provider,
    model,
    promptRaw: input.promptRaw.trim(),
    promptOptimized: input.promptOptimized?.trim() || null,
    params: input.params,
    status: 'queued',
    progress: 8,
    externalTaskId: null,
    outputAssets: [],
    errorMessage: null,
    parentJobId: input.parentJobId ?? null,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };

  const created = await createGenerationJob(initialJob);

  if (provider === 'sandbox') {
    // Advance immediately to running; subsequent progress advances deterministically on sync
    const running = await updateGenerationJob(created.id, {
      status: 'running',
      progress: 16,
    });
    return running ?? created;
  }

  // Kick off live provider execution asynchronously without blocking POST response
  void (async () => {
    try {
      await updateGenerationJob(created.id, { status: 'running', progress: 22 });
      const outcome = await executeProviderGeneration(created, provider);
      await updateGenerationJob(created.id, {
        status: outcome.status,
        progress: outcome.progress,
        externalTaskId: outcome.externalTaskId ?? null,
        outputAssets: outcome.outputAssets ?? [],
        errorMessage: outcome.errorMessage ?? null,
        completedAt:
          outcome.status === 'succeeded' ? new Date().toISOString() : null,
      });
    } catch (err) {
      await updateGenerationJob(created.id, {
        status: 'failed',
        progress: 0,
        errorMessage:
          err instanceof Error ? err.message : 'Generation request failed',
      });
    }
  })();

  return created;
}

export async function syncGenerationJob(
  job: GenerationJob
): Promise<GenerationJob> {
  if (job.status === 'succeeded' || job.status === 'failed') {
    return job;
  }

  if (job.provider === 'sandbox') {
    const elapsed = Date.now() - new Date(job.createdAt).getTime();
    const targetDuration =
      job.mediaType === 'video'
        ? SANDBOX_VIDEO_DURATION_MS
        : SANDBOX_IMAGE_DURATION_MS;

    if (elapsed >= targetDuration) {
      const assets = await buildSandboxAssets(job);
      const completed = await updateGenerationJob(job.id, {
        status: 'succeeded',
        progress: 100,
        outputAssets: assets,
        completedAt: new Date().toISOString(),
      });
      return completed ?? job;
    }

    const nextProgress = Math.max(
      18,
      Math.min(94, Math.round((elapsed / targetDuration) * 100))
    );
    if (nextProgress !== job.progress) {
      const updated = await updateGenerationJob(job.id, {
        status: 'running',
        progress: nextProgress,
      });
      return updated ?? job;
    }
    return job;
  }

  if (job.externalTaskId) {
    try {
      const polled = await pollExternalProviderTask(job);
      if (polled) {
        const updated = await updateGenerationJob(job.id, {
          status: polled.status,
          progress: polled.progress,
          ...(polled.outputAssets ? { outputAssets: polled.outputAssets } : {}),
          ...(polled.errorMessage ? { errorMessage: polled.errorMessage } : {}),
          ...(polled.status === 'succeeded'
            ? { completedAt: new Date().toISOString() }
            : {}),
        });
        return updated ?? job;
      }
    } catch (err) {
      console.warn(
        '[imago] Upstream task poll error:',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  return job;
}

export async function getSyncedGenerationJob(
  id: string
): Promise<GenerationJob | null> {
  const job = await getGenerationJobById(id);
  if (!job) return null;
  return syncGenerationJob(job);
}

export async function listSyncedGenerationJobs(
  limit = 40
): Promise<GenerationJob[]> {
  const jobs = await listGenerationJobs(limit);
  return Promise.all(jobs.map((job) => syncGenerationJob(job)));
}
