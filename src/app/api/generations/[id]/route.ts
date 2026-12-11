/**
 * [INPUT]: 依赖 next/server、src/lib/ai/job-runner.ts 与 src/lib/generation-store.ts
 * [OUTPUT]: 导出 GET/DELETE /api/generations/[id] 路由处理器，用于单任务状态同步轮询与历史记录删除
 * [POS]: src/app/api/generations/[id] 的单任务生命周期接口
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextResponse } from 'next/server';
import { getSyncedGenerationJob } from '@/lib/ai/job-runner';
import { deleteGenerationJob } from '@/lib/generation-store';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const job = await getSyncedGenerationJob(decodeURIComponent(id));
  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }
  return NextResponse.json({ job }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const deleted = await deleteGenerationJob(decodeURIComponent(id));
  if (!deleted) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}
