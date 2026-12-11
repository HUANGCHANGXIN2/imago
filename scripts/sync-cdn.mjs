#!/usr/bin/env node
/**
 * [INPUT]: 依赖 @aws-sdk/client-s3 与 Node.js fs/promises、path；读取 data/asset-manifest.json、public/assets/ 与可选 .env.local/.env
 * [OUTPUT]: 将 1,024 份静态资源幂等同步至 Cloudflare R2 / S3 兼容对象存储并产出 data/cdn-manifest.json；支持 --dry-run 离线全量校验
 * [POS]: scripts/ 中的对象存储 CDN 同步执行器，设置不可变长缓存与精确 MIME 类型以支撑边缘分发
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import fs from "node:fs/promises";
import path from "node:path";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");
const ASSET_MANIFEST_PATH = path.join(PROJECT_ROOT, "data", "asset-manifest.json");
const CDN_MANIFEST_PATH = path.join(PROJECT_ROOT, "data", "cdn-manifest.json");

const DRY_RUN = process.argv.includes("--dry-run");
const CONCURRENCY = Number(process.env.CDN_SYNC_CONCURRENCY || 8);
const MAX_RETRIES = Number(process.env.CDN_SYNC_MAX_RETRIES || 4);
const CACHE_CONTROL = "public, max-age=31536000, immutable";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Load .env.local then .env into process.env without overriding existing env vars.
 * Never logs any credential values.
 */
async function loadEnvFiles() {
  const candidates = [".env.local", ".env"];
  const loaded = [];
  for (const filename of candidates) {
    const filePath = path.join(PROJECT_ROOT, filename);
    let content;
    try {
      content = await fs.readFile(filePath, "utf8");
    } catch {
      continue;
    }

    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;

      let key = line.slice(0, eqIdx).trim();
      if (key.startsWith("export ")) {
        key = key.slice("export ".length).trim();
      }
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
      if (process.env[key] !== undefined && process.env[key] !== "") continue;

      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
    loaded.push(filename);
  }
  return loaded;
}

function normalizePrefix(prefix) {
  return String(prefix || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
}

function buildS3Key(publicUrl, prefix) {
  const cleanPath = String(publicUrl || "").replace(/^\/+/, "");
  if (!cleanPath) {
    throw new Error("Asset is missing publicUrl");
  }
  return prefix ? `${prefix}/${cleanPath}` : cleanPath;
}

function buildPublicCdnUrl(s3Key, cdnBaseUrl) {
  const base = String(cdnBaseUrl || "")
    .trim()
    .replace(/\/+$/, "");
  return base ? `${base}/${s3Key}` : `/${s3Key}`;
}

const FATAL_S3_PATTERNS = [
  /EPROTO|ssl3_read_bytes|handshake failure|ERR_TLS/i,
  /InvalidAccessKeyId|SignatureDoesNotMatch|AccessDenied|Unauthorized/i,
];

function isFatalS3Error(err) {
  const text = [err?.code, err?.name, err?.message].filter(Boolean).join(" ");
  return FATAL_S3_PATTERNS.some((re) => re.test(text));
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  let fatalError = null;

  async function loop() {
    while (true) {
      if (fatalError) return;
      const idx = nextIndex++;
      if (idx >= items.length) return;
      try {
        results[idx] = await worker(items[idx], idx);
      } catch (err) {
        if (err?.isFatal) {
          fatalError = err;
          return;
        }
        throw err;
      }
    }
  }

  const count = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: count }, () => loop()));
  if (fatalError) throw fatalError;
  return results;
}

async function withRetry(fn, label) {
  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (isFatalS3Error(err)) {
        err.isFatal = true;
        throw err;
      }
      const status = err?.$metadata?.httpStatusCode;
      const retryable = !status || status === 429 || status >= 500;
      if (!retryable || attempt === MAX_RETRIES) {
        throw err;
      }
      const delayMs = Math.min(15_000, 600 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 350);
      console.warn(`[sync-cdn] Retryable error on ${label} (attempt ${attempt}/${MAX_RETRIES}), waiting ${delayMs}ms...`);
      await sleep(delayMs);
    }
  }
  throw lastErr;
}

async function isRemoteUnchanged(client, bucket, key, expectedBytes) {
  try {
    const head = await client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
    return Number(head.ContentLength) === expectedBytes;
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode;
    if (status === 404 || err?.name === "NotFound" || err?.name === "NoSuchKey") {
      return false;
    }
    throw err;
  }
}

async function validateAssets(assets, keyPrefix, cdnBaseUrl) {
  const seenKeys = new Set();
  const mimeCounts = {};
  let totalBytes = 0;

  const plan = await runPool(assets, 16, async (asset) => {
    if (!asset?.localPath || !asset?.publicUrl || !asset?.mimeType) {
      throw new Error(`Invalid asset manifest entry: ${asset?.id || JSON.stringify(asset)}`);
    }

    const stat = await fs.stat(asset.localPath);
    if (!stat.isFile() || stat.size <= 0) {
      throw new Error(`Missing or 0-byte local asset: ${asset.localPath}`);
    }
    if (Number(asset.bytes) !== stat.size) {
      throw new Error(`Byte size mismatch for ${asset.localPath}: manifest=${asset.bytes}, disk=${stat.size}`);
    }

    const s3Key = buildS3Key(asset.publicUrl, keyPrefix);
    if (seenKeys.has(s3Key)) {
      throw new Error(`Duplicate target S3 key detected: ${s3Key}`);
    }
    seenKeys.add(s3Key);

    mimeCounts[asset.mimeType] = (mimeCounts[asset.mimeType] || 0) + 1;
    totalBytes += stat.size;

    return {
      id: asset.id,
      category: asset.category ?? null,
      workSlug: asset.workSlug ?? null,
      filename: asset.filename,
      localPath: asset.localPath,
      publicUrl: asset.publicUrl,
      s3Key,
      cdnUrl: buildPublicCdnUrl(s3Key, cdnBaseUrl),
      mimeType: asset.mimeType,
      bytes: stat.size,
      cacheControl: CACHE_CONTROL,
    };
  });

  return { plan, mimeCounts, totalBytes };
}

async function writeManifestAtomic(payload) {
  const tmpPath = `${CDN_MANIFEST_PATH}.tmp`;
  await fs.writeFile(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await fs.rename(tmpPath, CDN_MANIFEST_PATH);
}

async function main() {
  const loadedEnvFiles = await loadEnvFiles();
  const raw = await fs.readFile(ASSET_MANIFEST_PATH, "utf8");
  const manifest = JSON.parse(raw);
  const assets = Array.isArray(manifest?.assets) ? manifest.assets : [];
  if (assets.length === 0) {
    throw new Error(`No assets found in ${ASSET_MANIFEST_PATH}`);
  }

  const keyPrefix = normalizePrefix(process.env.CDN_KEY_PREFIX || "");
  const cdnBaseUrl = (process.env.NEXT_PUBLIC_CDN_BASE_URL || "").trim().replace(/\/+$/, "");

  const { plan, mimeCounts, totalBytes } = await validateAssets(assets, keyPrefix, cdnBaseUrl);

  if (DRY_RUN) {
    console.log("[sync-cdn] DRY RUN PASSED — all local assets, MIME types, and target S3 keys validated offline.");
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          envFilesChecked: loadedEnvFiles,
          r2Configured: Boolean(
            process.env.R2_ENDPOINT &&
              process.env.R2_ACCESS_KEY_ID &&
              process.env.R2_SECRET_ACCESS_KEY &&
              process.env.R2_BUCKET,
          ),
          totalFilesValidated: plan.length,
          totalBytes,
          totalMB: Number((totalBytes / 1024 / 1024).toFixed(2)),
          keyPrefix: keyPrefix || "(root)",
          cacheControl: CACHE_CONTROL,
          concurrency: CONCURRENCY,
          mimeCounts,
          sampleKeys: plan.slice(0, 3).map((item) => item.s3Key),
        },
        null,
        2,
      ),
    );
    return;
  }

  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;

  const missingVars = [
    ["R2_ENDPOINT", endpoint],
    ["R2_ACCESS_KEY_ID", accessKeyId],
    ["R2_SECRET_ACCESS_KEY", secretAccessKey],
    ["R2_BUCKET", bucket],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required R2/S3 env vars: ${missingVars.join(", ")}. Configure .env.local/.env or run with --dry-run.`,
    );
  }

  const client = new S3Client({
    region: process.env.R2_REGION || "auto",
    endpoint,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId, secretAccessKey },
  });

  let processed = 0;
  let uploaded = 0;
  let skipped = 0;
  const failures = [];
  const syncedFiles = [];

  console.log(`[sync-cdn] Syncing ${plan.length} assets to bucket "${bucket}" (concurrency=${CONCURRENCY})...`);

  await runPool(plan, CONCURRENCY, async (item) => {
    try {
      const unchanged = await withRetry(
        () => isRemoteUnchanged(client, bucket, item.s3Key, item.bytes),
        `HEAD ${item.s3Key}`,
      );

      let status;
      if (unchanged) {
        skipped++;
        status = "skipped";
      } else {
        const body = await fs.readFile(item.localPath);
        await withRetry(
          () =>
            client.send(
              new PutObjectCommand({
                Bucket: bucket,
                Key: item.s3Key,
                Body: body,
                ContentType: item.mimeType,
                CacheControl: CACHE_CONTROL,
              }),
            ),
          `PUT ${item.s3Key}`,
        );
        uploaded++;
        status = "uploaded";
      }

      syncedFiles.push({
        localPath: item.localPath,
        publicUrl: item.publicUrl,
        s3Key: item.s3Key,
        cdnUrl: item.cdnUrl,
        mimeType: item.mimeType,
        bytes: item.bytes,
        cacheControl: CACHE_CONTROL,
        status,
      });
    } catch (err) {
      if (err?.isFatal) throw err;
      failures.push({ s3Key: item.s3Key, error: err.message });
      console.error(`[sync-cdn] FAILED ${item.s3Key}: ${err.message}`);
    } finally {
      processed++;
      if (processed % 50 === 0 || processed === plan.length) {
        console.log(
          `  [cdn] ${processed}/${plan.length} (uploaded: ${uploaded}, skipped: ${skipped}, failed: ${failures.length})`,
        );
      }
    }
  });

  syncedFiles.sort((a, b) => a.s3Key.localeCompare(b.s3Key));

  const output = {
    generatedAt: new Date().toISOString(),
    bucket,
    keyPrefix: keyPrefix || "",
    cdnBaseUrl: cdnBaseUrl || null,
    cacheControl: CACHE_CONTROL,
    summary: {
      totalExpected: plan.length,
      totalSynced: syncedFiles.length,
      uploaded,
      skipped,
      failed: failures.length,
      totalBytes,
    },
    files: syncedFiles,
  };

  await writeManifestAtomic(output);

  console.log("[sync-cdn] Manifest written to data/cdn-manifest.json");
  console.log(JSON.stringify(output.summary, null, 2));

  if (failures.length > 0 || syncedFiles.length !== plan.length) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[sync-cdn] FATAL:", err.message || err);
  process.exit(1);
});
