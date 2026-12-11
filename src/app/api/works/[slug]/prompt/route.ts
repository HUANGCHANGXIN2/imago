/**
 * [INPUT]: 依赖 next/server 与 src/lib/data-source.ts 的 getWorkPromptBySlug
 * [OUTPUT]: 导出 GET /api/works/[slug]/prompt 路由处理器，按需返回双语提示词（promptZh/promptEn/promptSource/prompt）
 * [POS]: src/app/api/works/[slug]/prompt 的解耦提示词专属端点，支持双语切换与后续付费/鉴权网关扩展
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextResponse } from 'next/server';
import { getWorkPromptBySlug } from '@/lib/data-source';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const promptData = await getWorkPromptBySlug(decodeURIComponent(slug));
    if (!promptData) {
      return NextResponse.json(
        { error: `Work not found: ${slug}` },
        { status: 404 }
      );
    }

    return NextResponse.json(promptData, {
      status: 200,
      headers: {
        'Cache-Control': 'private, max-age=60',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load prompt';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
