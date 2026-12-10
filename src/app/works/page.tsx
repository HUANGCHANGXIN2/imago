/**
 * [INPUT]: 依赖 src/lib/data-source.ts 与 src/components/gallery-shell.tsx
 * [OUTPUT]: 导出 /works 服务端渲染画廊页面，注入全量作品元数据（不含 prompt 正文）
 * [POS]: src/app/works 的主画廊 SSR 路由入口
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { queryWorks } from '@/lib/data-source';
import { GalleryShell } from '@/components/gallery-shell';

export const dynamic = 'force-dynamic';

export default async function WorksPage() {
  const payload = await queryWorks();

  return (
    <GalleryShell
      initialWorks={payload.items}
      initialFacets={payload.facets}
    />
  );
}
