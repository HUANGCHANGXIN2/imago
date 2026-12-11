/**
 * [INPUT]: 依赖 node:fs、node:path、sharp、data/works.json 与 public/assets/ 本地静态封面图
 * [OUTPUT]: 生成轻量微缩高斯模糊占位清单 data/lqip-manifest.json（key=slug, value=WebP base64 data URI）
 * [POS]: scripts/ 的渐进式图片预加载离线构建工具，供 src/lib/data-source.ts 启动时一次性注入 WorkListItem.coverBlurDataUrl
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const WORKS_PATH = path.join(ROOT_DIR, 'data', 'works.json');
const OUTPUT_PATH = path.join(ROOT_DIR, 'data', 'lqip-manifest.json');

const LQIP_WIDTH = 20;
const LQIP_HEIGHT = 27;
const LQIP_QUALITY = 35;

async function main() {
  const raw = JSON.parse(fs.readFileSync(WORKS_PATH, 'utf-8'));
  const works = Array.isArray(raw.works) ? raw.works : [];
  const manifest = {};
  let generated = 0;
  let missing = 0;
  let totalBytes = 0;

  for (const work of works) {
    const relPath =
      work.coverImage ||
      work.media?.[0]?.thumbPath ||
      work.media?.[0]?.localPath;
    if (!relPath) {
      missing += 1;
      continue;
    }

    const normalized = relPath.startsWith('/') ? relPath.slice(1) : relPath;
    const absPath = path.join(ROOT_DIR, 'public', normalized);
    if (!fs.existsSync(absPath)) {
      missing += 1;
      continue;
    }

    const buf = await sharp(absPath)
      .resize(LQIP_WIDTH, LQIP_HEIGHT, { fit: 'cover', position: 'centre' })
      .webp({ quality: LQIP_QUALITY })
      .toBuffer();

    const dataUri = `data:image/webp;base64,${buf.toString('base64')}`;
    manifest[work.slug] = dataUri;
    totalBytes += dataUri.length;
    generated += 1;
  }

  fs.writeFileSync(
    OUTPUT_PATH,
    JSON.stringify(
      {
        version: 1,
        width: LQIP_WIDTH,
        height: LQIP_HEIGHT,
        count: generated,
        items: manifest,
      },
      null,
      2
    ) + '\n',
    'utf-8'
  );

  console.log(
    JSON.stringify(
      {
        generated,
        missing,
        avgBytesPerUri: generated > 0 ? Math.round(totalBytes / generated) : 0,
        outputSizeKB: +(fs.statSync(OUTPUT_PATH).size / 1024).toFixed(1),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('[generate-lqip] Failed:', err);
  process.exit(1);
});
