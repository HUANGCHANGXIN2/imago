/**
 * [INPUT]: 依赖 @aws-sdk/client-s3、node:crypto、node:fs/promises、node:path 与 src/lib/cdn.ts
 * [OUTPUT]: 导出 isR2UploadConfigured、uploadBufferToStorage 与 persistRemoteMediaToStorage（将上传参考图或上游生成资产持久落盘至 R2 CDN 或本地 public/assets）
 * [POS]: src/lib 的对象存储写入边界，保障生图/生视频临时链接永久化与参考图直传
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getCdnBaseUrl } from '@/lib/cdn';

let cachedS3: S3Client | null = null;
let cachedEndpoint: string | null = null;

export function isR2UploadConfigured(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET?.trim()
  );
}

function getS3Client(): S3Client | null {
  if (!isR2UploadConfigured()) return null;
  const endpoint = process.env.R2_ENDPOINT!.trim();
  if (!cachedS3 || cachedEndpoint !== endpoint) {
    cachedS3 = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!.trim(),
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!.trim(),
      },
    });
    cachedEndpoint = endpoint;
  }
  return cachedS3;
}

function inferExtension(contentType: string, fallback = 'png'): string {
  const lower = contentType.toLowerCase();
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('png')) return 'png';
  if (lower.includes('mp4')) return 'mp4';
  if (lower.includes('webm')) return 'webm';
  return fallback;
}

export interface StoredMediaObject {
  url: string;
  storageKey: string;
  contentType: string;
  sizeBytes: number;
  storage: 'r2' | 'local';
}

export async function uploadBufferToStorage(params: {
  buffer: Buffer;
  contentType: string;
  folder: 'generated/images' | 'generated/videos' | 'uploads/references';
  ext?: string;
}): Promise<StoredMediaObject> {
  const ext = (params.ext || inferExtension(params.contentType)).replace(
    /^\./,
    ''
  );
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomId = crypto.randomBytes(8).toString('hex');
  const relativeAssetPath = `assets/${params.folder}/${datePart}/${randomId}.${ext}`;

  const s3 = getS3Client();
  if (s3) {
    const prefix = (process.env.CDN_KEY_PREFIX || '').replace(/^\/+|\/+$/g, '');
    const key = prefix ? `${prefix}/${relativeAssetPath}` : relativeAssetPath;
    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET!.trim(),
        Key: key,
        Body: params.buffer,
        ContentType: params.contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );
    const cdnBase = getCdnBaseUrl();
    const url = cdnBase ? `${cdnBase}/${relativeAssetPath}` : `/${relativeAssetPath}`;
    return {
      url,
      storageKey: key,
      contentType: params.contentType,
      sizeBytes: params.buffer.byteLength,
      storage: 'r2',
    };
  }

  const localAbsPath = path.join(process.cwd(), 'public', relativeAssetPath);
  await fs.mkdir(path.dirname(localAbsPath), { recursive: true });
  await fs.writeFile(localAbsPath, params.buffer);
  return {
    url: `/${relativeAssetPath}`,
    storageKey: relativeAssetPath,
    contentType: params.contentType,
    sizeBytes: params.buffer.byteLength,
    storage: 'local',
  };
}

export async function persistRemoteMediaToStorage(params: {
  sourceUrl: string;
  folder: 'generated/images' | 'generated/videos';
  fallbackContentType: string;
}): Promise<StoredMediaObject> {
  const { sourceUrl, folder, fallbackContentType } = params;

  if (sourceUrl.startsWith('data:')) {
    const match = sourceUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      throw new Error('Invalid base64 data URI returned by provider');
    }
    const contentType = match[1] || fallbackContentType;
    const buffer = Buffer.from(match[2], 'base64');
    return uploadBufferToStorage({ buffer, contentType, folder });
  }

  const res = await fetch(sourceUrl);
  if (!res.ok) {
    throw new Error(`Failed to download generated media (${res.status})`);
  }
  const contentType =
    res.headers.get('content-type')?.split(';')[0]?.trim() || fallbackContentType;
  const arrayBuffer = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  return uploadBufferToStorage({ buffer, contentType, folder });
}
