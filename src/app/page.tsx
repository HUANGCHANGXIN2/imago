/**
 * [INPUT]: 依赖 src/lib/data-source.ts、src/lib/ai/job-runner.ts、src/lib/ai/models.ts 与 src/components/gallery-shell.tsx
 * [OUTPUT]: 导出 / 根路由服务端渲染页面，注入全量作品目录、实时生成任务列表与供应商能力状态
 * [POS]: src/app 的 IMAGO 融合工作台首页入口
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { queryWorks } from '@/lib/data-source';
import { listSyncedGenerationJobs } from '@/lib/ai/job-runner';
import { resolveProviderCapabilities } from '@/lib/ai/models';
import { GalleryShell } from '@/components/gallery-shell';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [payload, initialJobs] = await Promise.all([
    queryWorks(),
    listSyncedGenerationJobs(36),
  ]);
  const initialCapabilities = resolveProviderCapabilities();

  return (
    <GalleryShell
      initialWorks={payload.items}
      initialFacets={payload.facets}
      initialJobs={initialJobs}
      initialCapabilities={initialCapabilities}
    />
  );
}
