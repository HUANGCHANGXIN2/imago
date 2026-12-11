/**
 * [INPUT]: 依赖 node:fs/promises、node:path、src/lib/db.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 createGenerationJob、listGenerationJobs、getGenerationJobById、updateGenerationJob、deleteGenerationJob 与 savePromptRevision 双模持久化操作
 * [POS]: src/lib 的工作台任务与提示词演化存储层，支持 Neon Postgres 主存与本地 JSON 透明降级
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { getNeonSql, withNeonRetry } from '@/lib/db';
import type {
  AiProviderId,
  GeneratedAsset,
  GenerationJob,
  GenerationMediaType,
  GenerationParams,
  GenerationStatus,
  PromptOptimizeResult,
} from '@/types/studio';

const LOCAL_STORE_PATH = path.join(process.cwd(), 'data', 'generations-local.json');

interface LocalStudioStore {
  jobs: GenerationJob[];
  revisions: PromptOptimizeResult[];
}

async function readLocalStore(): Promise<LocalStudioStore> {
  try {
    const raw = await fs.readFile(LOCAL_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalStudioStore>;
    return {
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      revisions: Array.isArray(parsed.revisions) ? parsed.revisions : [],
    };
  } catch {
    return { jobs: [], revisions: [] };
  }
}

async function writeLocalStore(store: LocalStudioStore): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_STORE_PATH), { recursive: true });
  await fs.writeFile(LOCAL_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function parseJsonValue<T>(raw: unknown, fallback: T): T {
  if (raw == null) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

function mapRowToJob(row: Record<string, unknown>): GenerationJob {
  const params = parseJsonValue<GenerationParams>(row.params_json, {
    aspectRatio: '3:4',
  });
  const outputAssets = parseJsonValue<GeneratedAsset[]>(
    row.output_assets_json,
    []
  );
  return {
    id: String(row.id),
    mediaType: (row.media_type as GenerationMediaType) || 'image',
    provider: (row.provider as AiProviderId) || 'sandbox',
    model: String(row.model || ''),
    promptRaw: String(row.prompt_raw || ''),
    promptOptimized: row.prompt_optimized ? String(row.prompt_optimized) : null,
    params,
    status: (row.status as GenerationStatus) || 'queued',
    progress: Number(row.progress ?? 0),
    externalTaskId: row.external_task_id ? String(row.external_task_id) : null,
    outputAssets: Array.isArray(outputAssets) ? outputAssets : [],
    errorMessage: row.error_message ? String(row.error_message) : null,
    parentJobId: row.parent_job_id ? String(row.parent_job_id) : null,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at || new Date().toISOString()),
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at || new Date().toISOString()),
    completedAt:
      row.completed_at instanceof Date
        ? row.completed_at.toISOString()
        : row.completed_at
          ? String(row.completed_at)
          : null,
  };
}

export async function createGenerationJob(
  job: GenerationJob
): Promise<GenerationJob> {
  const sql = getNeonSql();
  if (!sql) {
    const store = await readLocalStore();
    store.jobs = [job, ...store.jobs].slice(0, 120);
    await writeLocalStore(store);
    return job;
  }

  const rows = await withNeonRetry(async () =>
    sql`
      INSERT INTO generation_jobs (
        id,
        media_type,
        provider,
        model,
        prompt_raw,
        prompt_optimized,
        params_json,
        status,
        progress,
        external_task_id,
        output_assets_json,
        error_message,
        parent_job_id,
        created_at,
        updated_at,
        completed_at
      )
      VALUES (
        ${job.id},
        ${job.mediaType},
        ${job.provider},
        ${job.model},
        ${job.promptRaw},
        ${job.promptOptimized},
        ${JSON.stringify(job.params)}::jsonb,
        ${job.status},
        ${job.progress},
        ${job.externalTaskId},
        ${JSON.stringify(job.outputAssets)}::jsonb,
        ${job.errorMessage},
        ${job.parentJobId},
        ${job.createdAt}::timestamptz,
        ${job.updatedAt}::timestamptz,
        ${job.completedAt}::timestamptz
      )
      RETURNING *
    `
  );

  return rows[0] ? mapRowToJob(rows[0] as Record<string, unknown>) : job;
}

export async function listGenerationJobs(limit = 40): Promise<GenerationJob[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  const sql = getNeonSql();
  if (!sql) {
    const store = await readLocalStore();
    return store.jobs.slice(0, safeLimit);
  }

  try {
    const rows = await withNeonRetry(async () =>
      sql`
        SELECT *
        FROM generation_jobs
        ORDER BY created_at DESC
        LIMIT ${safeLimit}
      `
    );
    return rows.map((row) => mapRowToJob(row as Record<string, unknown>));
  } catch (err) {
    console.warn(
      '[imago] Failed to query generation_jobs from Neon, falling back to local store:',
      err instanceof Error ? err.message : String(err)
    );
    const store = await readLocalStore();
    return store.jobs.slice(0, safeLimit);
  }
}

export async function getGenerationJobById(
  id: string
): Promise<GenerationJob | null> {
  const sql = getNeonSql();
  if (!sql) {
    const store = await readLocalStore();
    return store.jobs.find((j) => j.id === id) ?? null;
  }

  const rows = await withNeonRetry(async () =>
    sql`SELECT * FROM generation_jobs WHERE id = ${id} LIMIT 1`
  );
  if (!rows.length) return null;
  return mapRowToJob(rows[0] as Record<string, unknown>);
}

export async function updateGenerationJob(
  id: string,
  patch: Partial<
    Pick<
      GenerationJob,
      | 'provider'
      | 'status'
      | 'progress'
      | 'externalTaskId'
      | 'outputAssets'
      | 'errorMessage'
      | 'completedAt'
    >
  >
): Promise<GenerationJob | null> {
  const now = new Date().toISOString();
  const sql = getNeonSql();

  if (!sql) {
    const store = await readLocalStore();
    const idx = store.jobs.findIndex((j) => j.id === id);
    if (idx === -1) return null;
    const updated: GenerationJob = {
      ...store.jobs[idx],
      ...patch,
      updatedAt: now,
    };
    store.jobs[idx] = updated;
    await writeLocalStore(store);
    return updated;
  }

  const current = await getGenerationJobById(id);
  if (!current) return null;

  const merged: GenerationJob = {
    ...current,
    ...patch,
    updatedAt: now,
  };

  const rows = await withNeonRetry(async () =>
    sql`
      UPDATE generation_jobs
      SET
        provider = ${merged.provider},
        status = ${merged.status},
        progress = ${merged.progress},
        external_task_id = ${merged.externalTaskId},
        output_assets_json = ${JSON.stringify(merged.outputAssets)}::jsonb,
        error_message = ${merged.errorMessage},
        updated_at = ${merged.updatedAt}::timestamptz,
        completed_at = ${merged.completedAt}::timestamptz
      WHERE id = ${id}
      RETURNING *
    `
  );

  return rows[0] ? mapRowToJob(rows[0] as Record<string, unknown>) : merged;
}

export async function deleteGenerationJob(id: string): Promise<boolean> {
  const sql = getNeonSql();
  if (!sql) {
    const store = await readLocalStore();
    const before = store.jobs.length;
    store.jobs = store.jobs.filter((j) => j.id !== id);
    if (store.jobs.length === before) return false;
    await writeLocalStore(store);
    return true;
  }

  const rows = await withNeonRetry(async () =>
    sql`DELETE FROM generation_jobs WHERE id = ${id} RETURNING id`
  );
  return rows.length > 0;
}

export async function savePromptRevision(
  revision: PromptOptimizeResult,
  sourceWorkSlug?: string | null
): Promise<void> {
  const sql = getNeonSql();
  if (!sql) {
    const store = await readLocalStore();
    store.revisions = [revision, ...store.revisions].slice(0, 120);
    await writeLocalStore(store);
    return;
  }

  try {
    await withNeonRetry(async () =>
      sql`
        INSERT INTO prompt_revisions (
          id,
          media_type,
          style_preset,
          provider,
          model,
          prompt_raw,
          prompt_zh,
          prompt_en,
          rationale,
          source_work_slug,
          created_at
        )
        VALUES (
          ${revision.revisionId},
          ${revision.mediaType},
          ${revision.stylePreset},
          ${revision.provider},
          ${revision.model},
          ${revision.promptRaw},
          ${revision.promptZh},
          ${revision.promptEn},
          ${revision.rationale},
          ${sourceWorkSlug ?? null},
          ${revision.createdAt}::timestamptz
        )
      `
    );
  } catch (err) {
    console.warn(
      '[imago] Failed to persist prompt_revision to Neon:',
      err instanceof Error ? err.message : String(err)
    );
  }
}
