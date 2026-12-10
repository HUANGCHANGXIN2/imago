/**
 * [INPUT]: 依赖 next/server 与 src/lib/data-source.ts 的 getWorkBySlug
 * [OUTPUT]: 导出 GET /api/works/[slug] 路由处理器，返回单个作品详情元数据（不含 prompt 正文）
 * [POS]: src/app/api/works/[slug] 的作品详情元数据 API 端点
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextResponse } from 'next/server';
import { getWorkBySlug } from '@/lib/data-source';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const work = await getWorkBySlug(decodeURIComponent(slug));
    if (!work) {
      return NextResponse.json(
        { error: `Work not found: ${slug}` },
        { status: 404 }
      );
    }

    return NextResponse.json(work, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load work';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
