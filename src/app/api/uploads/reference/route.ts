/**
 * [INPUT]: 依赖 next/server 与 src/lib/r2-storage.ts
 * [OUTPUT]: 导出 POST /api/uploads/reference 路由处理器，校验图片 MIME 与 10MB 体积上限后直传 R2/本地存储
 * [POS]: src/app/api/uploads/reference 的参考图与视频首尾帧上传接口
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextResponse } from 'next/server';
import { uploadBufferToStorage } from '@/lib/r2-storage';

export const dynamic = 'force-dynamic';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Image file is required' },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: 'Only JPEG, PNG, and WebP images are supported' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: 'Image size must be 10MB or less' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await uploadBufferToStorage({
      buffer,
      contentType: file.type,
      folder: 'uploads/references',
    });

    return NextResponse.json(stored, {
      status: 201,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Reference upload failed',
      },
      { status: 500 }
    );
  }
}
