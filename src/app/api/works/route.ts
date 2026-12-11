/**
 * [INPUT]: 依赖 next/server 与 src/lib/data-source.ts 的 queryWorks
 * [OUTPUT]: 导出 GET /api/works 路由处理器，支持 tag/hasPrompt/promptSource/isVideo/q/limit/offset 筛选且严格剥离 prompt 正文
 * [POS]: src/app/api/works 的作品列表 API 端点
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextRequest, NextResponse } from 'next/server';
import { queryWorks } from '@/lib/data-source';
import type { PromptSource } from '@/types/portfolio';

export const dynamic = 'force-dynamic';

function parseOptionalBool(val: string | null): boolean | undefined {
  if (val === 'true' || val === '1') return true;
  if (val === 'false' || val === '0') return false;
  return undefined;
}

function parseOptionalInt(val: string | null): number | undefined {
  if (!val) return undefined;
  const parsed = Number.parseInt(val, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function parsePromptSource(val: string | null): PromptSource | undefined {
  if (val === 'original' || val === 'inferred') return val;
  return undefined;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const tag = searchParams.get('tag')?.trim() || undefined;
    const q = searchParams.get('q')?.trim() || undefined;
    const hasPrompt = parseOptionalBool(searchParams.get('hasPrompt'));
    const promptSource = parsePromptSource(searchParams.get('promptSource'));
    const isVideo = parseOptionalBool(searchParams.get('isVideo'));
    const limit = parseOptionalInt(searchParams.get('limit'));
    const offset = parseOptionalInt(searchParams.get('offset'));

    const payload = await queryWorks({
      tag,
      q,
      hasPrompt,
      promptSource,
      isVideo,
      limit,
      offset,
    });

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to query works';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
