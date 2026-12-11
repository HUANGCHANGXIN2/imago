/**
 * [INPUT]: 依赖 src/lib/data-source.ts、src/lib/ai/job-runner.ts、src/lib/ai/models.ts 与 src/components/gallery-shell.tsx
 * [OUTPUT]: 导出 /works 兼容服务端渲染工作台画廊页面，保持既有深链与锚点兼容
 * [POS]: src/app/works 的画廊兼容入口，与根路径 / 共享统一 GalleryShell
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { queryWorks } from '@/lib/data-source';
import { listSyncedGenerationJobs } from '@/lib/ai/job-runner';
import { resolveProviderCapabilities } from '@/lib/ai/models';
import { GalleryShell } from '@/components/gallery-shell';

export const dynamic = 'force-dynamic';

export default async function WorksPage() {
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
