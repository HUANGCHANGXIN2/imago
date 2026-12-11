/**
 * [INPUT]: 依赖 next/server、src/lib/ai/models.ts、src/lib/ai/prompt-optimizer.ts 与 src/types/studio.ts
 * [OUTPUT]: 导出 POST /api/prompts/optimize 路由处理器，返回结构化中英双语优化提示词与改写说明
 * [POS]: src/app/api/prompts/optimize 的提示词优化接口，供工作台内联优化器调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextResponse } from 'next/server';
import { PROMPT_STYLE_PRESETS } from '@/lib/ai/models';
import { optimizePrompt } from '@/lib/ai/prompt-optimizer';
import type { GenerationMediaType, PromptStylePreset } from '@/types/studio';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      prompt?: unknown;
      mediaType?: unknown;
      stylePreset?: unknown;
      sourceWorkSlug?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      return NextResponse.json(
        { error: 'Prompt is required' },
        { status: 400 }
      );
    }
    if (prompt.length > 4000) {
      return NextResponse.json(
        { error: 'Prompt exceeds 4000 characters' },
        { status: 400 }
      );
    }

    const mediaType: GenerationMediaType =
      body.mediaType === 'video' ? 'video' : 'image';
    const rawPreset =
      typeof body.stylePreset === 'string' ? body.stylePreset : 'editorial';
    const stylePreset: PromptStylePreset = (
      PROMPT_STYLE_PRESETS as readonly string[]
    ).includes(rawPreset)
      ? (rawPreset as PromptStylePreset)
      : mediaType === 'video'
        ? 'motion'
        : 'editorial';

    const sourceWorkSlug =
      typeof body.sourceWorkSlug === 'string' && body.sourceWorkSlug.trim()
        ? body.sourceWorkSlug.trim()
        : null;

    const result = await optimizePrompt({
      prompt,
      mediaType,
      stylePreset,
      sourceWorkSlug,
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Prompt optimization failed',
      },
      { status: 500 }
    );
  }
}
