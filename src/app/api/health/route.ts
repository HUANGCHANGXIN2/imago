/**
 * [INPUT]: 依赖 next/server 与 src/lib/data-source.ts 的 getHealthSummary
 * [OUTPUT]: 导出 GET /api/health 路由处理器，返回数据源模式、CDN 模式与作品总数
 * [POS]: src/app/api/health 的服务健康探针端点
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextResponse } from 'next/server';
import { getHealthSummary } from '@/lib/data-source';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const summary = await getHealthSummary();
    return NextResponse.json(summary, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Health check failed';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
