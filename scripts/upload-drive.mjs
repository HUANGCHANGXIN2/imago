#!/usr/bin/env node
/**
 * [INPUT]: 依赖 Node.js 内置 fs/promises、path、child_process 与 gdrive CLI；读取 data/asset-manifest.json 与 public/assets/ 本地资源文件
 * [OUTPUT]: 在 Google Drive 创建 alexselin-works 目录树并上传全部资源，输出 data/drive-manifest.json 清单
 * [POS]: scripts/ 中的 Google Drive 幂等上传执行器，消费 scraper 产出的 asset-manifest.json 并为 verifier 与前端提供 drive-manifest.json
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");
const ASSET_MANIFEST_PATH = path.join(PROJECT_ROOT, "data", "asset-manifest.json");
const DRIVE_MANIFEST_PATH = path.join(PROJECT_ROOT, "data", "drive-manifest.json");

const ROOT_FOLDER_NAME = process.env.DRIVE_ROOT_FOLDER || "alexselin-works";
const FOLDER_CONCURRENCY = Number(process.env.DRIVE_FOLDER_CONCURRENCY || 5);
const UPLOAD_CONCURRENCY = Number(process.env.DRIVE_UPLOAD_CONCURRENCY || 5);
const MAX_RETRIES = Number(process.env.DRIVE_MAX_RETRIES || 15);
const CMD_TIMEOUT_MS = Number(process.env.DRIVE_CMD_TIMEOUT_MS || 180_000);
const FOLDER_MIME = "application/vnd.google-apps.folder";

let globalCooldownUntil = 0;

const FATAL_PATTERNS = [
  /violates the current security policy/i,
  /needs authentication/i,
  /no credentials found/i,
  /invalid_grant/i,
];

function folderUrl(id) {
  return `https://drive.google.com/drive/folders/${id}`;
}

function fileUrl(id) {
  return `https://drive.google.com/file/d/${id}/view`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isFatalError(message) {
  return FATAL_PATTERNS.some((pattern) => pattern.test(message));
}

function isRetryableError(message) {
  return (
    /429|rateLimitExceeded|userRateLimitExceeded|RATE_LIMIT_EXCEEDED|quota|too many requests/i.test(message) ||
    /500|502|503|504|internalError|backendError|timeout|timed out|ECONNRESET|ETIMEDOUT|EOF|connection reset/i.test(
      message,
    )
  );
}

function computeRateLimitWaitMs(message, attempt) {
  const match = message.match(/"window_start_time"\s*:\s*"?(\d{9,12})"?/);
  if (match) {
    const windowStartSec = Number(match[1]);
    const nowMs = Date.now();
    const windowEndMs = (windowStartSec + 61) * 1000;
    const delta = windowEndMs - nowMs;
    if (delta > 0 && delta <= 75_000) {
      return delta + Math.floor(Math.random() * 1500);
    }
  }
  return Math.min(45_000, 2000 * 2 ** Math.min(attempt - 1, 5)) + Math.floor(Math.random() * 1200);
}

/**
 * Execute bare `gdrive` CLI with retry/backoff on transient errors and immediate abort on auth/policy gates.
 */
async function runGdrive(args, { retries = MAX_RETRIES } = {}) {
  let lastError = null;
  for (let attempt = 1; attempt <= retries; attempt++) {
    const waitGlobal = globalCooldownUntil - Date.now();
    if (waitGlobal > 0) {
      await sleep(waitGlobal);
    }

    try {
      const { stdout, stderr } = await execFileAsync("gdrive", args, {
        maxBuffer: 32 * 1024 * 1024,
        timeout: CMD_TIMEOUT_MS,
      });
      return { stdout: stdout.trim(), stderr: stderr.trim() };
    } catch (err) {
      const combined = [err.message, err.stdout, err.stderr].filter(Boolean).join("\n");
      lastError = new Error(`gdrive ${args.join(" ")} failed (attempt ${attempt}/${retries}): ${combined}`);

      if (isFatalError(combined)) {
        lastError.isFatal = true;
        throw lastError;
      }

      if (attempt < retries && isRetryableError(combined)) {
        const backoffMs = computeRateLimitWaitMs(combined, attempt);
        if (/rateLimitExceeded|RATE_LIMIT_EXCEEDED|429/i.test(combined)) {
          const until = Date.now() + backoffMs;
          if (until > globalCooldownUntil) {
            globalCooldownUntil = until;
            console.warn(`[upload-drive] Rate limit hit (attempt ${attempt}/${retries}), pausing all workers for ${(backoffMs / 1000).toFixed(1)}s...`);
          }
        } else {
          console.warn(`[upload-drive] Retryable error (attempt ${attempt}/${retries}), sleeping ${(backoffMs / 1000).toFixed(1)}s...`);
        }
        await sleep(backoffMs);
        continue;
      }

      if (attempt < retries) {
        const backoffMs = 1500 * attempt + Math.floor(Math.random() * 400);
        console.warn(`[upload-drive] Command error (attempt ${attempt}/${retries}), retrying in ${backoffMs}ms: ${combined.slice(0, 200)}`);
        await sleep(backoffMs);
        continue;
      }

      throw lastError;
    }
  }
  throw lastError;
}

/**
 * Parse a Drive ID (and optional URL) from `gdrive` JSON or plain-text stdout.
 */
function parseDriveIdAndUrl(stdout, isFolder) {
  if (!stdout) {
    throw new Error("Empty stdout from gdrive command");
  }

  try {
    const parsed = JSON.parse(stdout);
    const obj = Array.isArray(parsed) ? parsed[0] : parsed?.file || parsed?.folder || parsed;
    const id = obj?.id || obj?.fileId || obj?.folderId;
    if (id && typeof id === "string") {
      const url = obj?.webViewLink || obj?.url || (isFolder ? folderUrl(id) : fileUrl(id));
      return { id, url };
    }
  } catch {
    // Fall through to plain-text parsing
  }

  // Try matching URL first
  const urlMatch = stdout.match(/https:\/\/drive\.google\.com\/(?:drive\/folders|file\/d)\/([A-Za-z0-9_-]{10,})/);
  if (urlMatch) {
    const id = urlMatch[1];
    return { id, url: isFolder ? folderUrl(id) : fileUrl(id) };
  }

  // Try matching explicit ID label: "ID: 1abc..." or "(id: 1abc...)" or "id=1abc..."
  const idLabelMatch = stdout.match(/\b(?:file\s*id|folder\s*id|id)\s*[:=]\s*["']?([A-Za-z0-9_-]{15,})["']?/i);
  if (idLabelMatch) {
    const id = idLabelMatch[1];
    return { id, url: isFolder ? folderUrl(id) : fileUrl(id) };
  }

  // Try matching parenthesized Drive ID: "Uploaded foo.webp (1abc...)" or "Created folder foo (1abc...)"
  const parenMatch = stdout.match(/\(([A-Za-z0-9_-]{20,})\)/);
  if (parenMatch) {
    const id = parenMatch[1];
    return { id, url: isFolder ? folderUrl(id) : fileUrl(id) };
  }

  // Last resort: standalone Drive ID token (typically 28-44 chars)
  const tokenMatch = stdout.match(/\b([A-Za-z0-9_-]{25,64})\b/);
  if (tokenMatch) {
    const id = tokenMatch[1];
    return { id, url: isFolder ? folderUrl(id) : fileUrl(id) };
  }

  throw new Error(`Could not parse Drive ID from output:\n${stdout}`);
}

async function listFolderChildren(folderId) {
  const { stdout } = await runGdrive(["readonly", "ls", folderId, "--max", "0", "--json"]);
  if (!stdout) return [];
  const parsed = JSON.parse(stdout);
  return Array.isArray(parsed) ? parsed : [];
}

async function findRootFolder(name) {
  const { stdout } = await runGdrive(["readonly", "search", "--name-exact", name, "--type", "folder", "--json"]);
  if (!stdout) return null;
  const parsed = JSON.parse(stdout);
  const items = Array.isArray(parsed) ? parsed : [];
  // Prefer a non-trashed folder located directly in My Drive root if multiple match
  const exact = items.find((item) => item.name === name && item.mimeType === FOLDER_MIME && !item.trashed);
  return exact || null;
}

async function createFolder(name, parentId = null) {
  const args = ["mutate", "mkdir", name];
  if (parentId) {
    args.push("--parent", parentId);
  }
  args.push("--json");
  const { stdout } = await runGdrive(args);
  return parseDriveIdAndUrl(stdout, true);
}

async function uploadFile(localPath, parentId, mimeType) {
  const args = ["mutate", "upload", localPath, "--parent", parentId];
  if (mimeType) {
    args.push("--mime-type", mimeType);
  }
  args.push("--json");
  const { stdout } = await runGdrive(args);
  return parseDriveIdAndUrl(stdout, false);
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

  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => loop()));
  if (fatalError) throw fatalError;
  return results;
}

function buildManifestPayload({ rootFolder, foldersMap, filesByKey, totalExpected, failedCount }) {
  const folders = Array.from(foldersMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((f) => ({
      key: f.key,
      name: f.name,
      parentId: f.parentId,
      id: f.id,
      url: f.url,
      fileCount: f.fileCount,
    }));

  const files = Array.from(filesByKey.values()).sort((a, b) => a.localPath.localeCompare(b.localPath));

  return {
    rootFolder: {
      name: rootFolder.name,
      id: rootFolder.id,
      url: rootFolder.url,
    },
    folders,
    files,
    summary: {
      totalExpected,
      totalUploaded: files.length,
      failedCount,
      uploadedAt: new Date().toISOString(),
    },
  };
}

async function writeManifestAtomic(payload) {
  const tmpPath = `${DRIVE_MANIFEST_PATH}.tmp`;
  await fs.writeFile(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await fs.rename(tmpPath, DRIVE_MANIFEST_PATH);
}

async function main() {
  const raw = await fs.readFile(ASSET_MANIFEST_PATH, "utf8");
  const assetManifest = JSON.parse(raw);
  const assets = Array.isArray(assetManifest.assets) ? assetManifest.assets : [];
  if (assets.length === 0) {
    throw new Error(`No assets found in ${ASSET_MANIFEST_PATH}`);
  }

  console.log(`[upload-drive] Loaded ${assets.length} assets from data/asset-manifest.json`);

  // Verify every local asset exists and is non-empty before mutating Drive
  for (const asset of assets) {
    const stat = await fs.stat(asset.localPath);
    if (!stat.isFile() || stat.size === 0) {
      throw new Error(`Missing or empty local asset: ${asset.localPath}`);
    }
  }

  // 1. Ensure root folder exists
  let rootExisting = await findRootFolder(ROOT_FOLDER_NAME);
  let rootFolder;
  let rootChildren = [];
  if (rootExisting) {
    rootFolder = {
      name: ROOT_FOLDER_NAME,
      id: rootExisting.id,
      url: folderUrl(rootExisting.id),
    };
    console.log(`[upload-drive] Reusing existing root folder "${ROOT_FOLDER_NAME}" (${rootFolder.id})`);
    rootChildren = await listFolderChildren(rootFolder.id);
  } else {
    const created = await createFolder(ROOT_FOLDER_NAME);
    rootFolder = {
      name: ROOT_FOLDER_NAME,
      id: created.id,
      url: created.url,
    };
    console.log(`[upload-drive] Created root folder "${ROOT_FOLDER_NAME}" (${rootFolder.id})`);
  }

  // Collect all unique folder keys from assets (e.g. "site", "fonts", "works/work-001-...")
  const folderKeySet = new Set();
  for (const asset of assets) {
    const folderKey = String(asset.folderName || "").replace(/^\/+|\/+$/g, "");
    if (!folderKey) {
      throw new Error(`Asset ${asset.id || asset.filename} is missing folderName`);
    }
    const parts = folderKey.split("/");
    for (let i = 1; i <= parts.length; i++) {
      folderKeySet.add(parts.slice(0, i).join("/"));
    }
  }

  const topLevelKeys = Array.from(folderKeySet)
    .filter((k) => !k.includes("/"))
    .sort();
  const secondLevelKeys = Array.from(folderKeySet)
    .filter((k) => k.includes("/"))
    .sort();

  const foldersMap = new Map();
  // Map of folderKey -> existing child files Map<filename, { id, url, size }>
  const existingFilesByFolderKey = new Map();

  // 2. Ensure top-level folders (site, fonts, works, etc.)
  const rootChildFolders = new Map(
    rootChildren.filter((c) => c.mimeType === FOLDER_MIME).map((c) => [c.name, c]),
  );

  for (const key of topLevelKeys) {
    const existing = rootChildFolders.get(key);
    if (existing) {
      foldersMap.set(key, {
        key,
        name: key,
        parentId: rootFolder.id,
        id: existing.id,
        url: folderUrl(existing.id),
        fileCount: 0,
        existedBefore: true,
      });
    } else {
      const created = await createFolder(key, rootFolder.id);
      foldersMap.set(key, {
        key,
        name: key,
        parentId: rootFolder.id,
        id: created.id,
        url: created.url,
        fileCount: 0,
        existedBefore: false,
      });
    }
  }
  console.log(`[upload-drive] Top-level folders ready: ${topLevelKeys.join(", ")}`);

  // For any top-level folder that already existed, list its children once
  const existingSubfoldersByParentKey = new Map();
  for (const key of topLevelKeys) {
    const info = foldersMap.get(key);
    if (info.existedBefore) {
      const children = await listFolderChildren(info.id);
      const subMap = new Map();
      const fileMap = new Map();
      for (const child of children) {
        if (child.mimeType === FOLDER_MIME) {
          subMap.set(child.name, child);
        } else {
          fileMap.set(child.name, {
            id: child.id,
            url: fileUrl(child.id),
            size: Number(child.size || 0),
          });
        }
      }
      existingSubfoldersByParentKey.set(key, subMap);
      existingFilesByFolderKey.set(key, fileMap);
    } else {
      existingSubfoldersByParentKey.set(key, new Map());
      existingFilesByFolderKey.set(key, new Map());
    }
  }

  // 3. Ensure second-level folders (e.g., works/<slug>)
  let createdSubfolders = 0;
  let reusedSubfolders = 0;
  console.log(`[upload-drive] Ensuring ${secondLevelKeys.length} subfolders (concurrency=${FOLDER_CONCURRENCY})...`);

  await runPool(secondLevelKeys, FOLDER_CONCURRENCY, async (key) => {
    const parts = key.split("/");
    if (parts.length !== 2) {
      throw new Error(`Unsupported nested folder depth for key: ${key}`);
    }
    const [parentKey, name] = parts;
    const parentInfo = foldersMap.get(parentKey);
    const existingSub = existingSubfoldersByParentKey.get(parentKey)?.get(name);

    if (existingSub) {
      reusedSubfolders++;
      foldersMap.set(key, {
        key,
        name,
        parentId: parentInfo.id,
        id: existingSub.id,
        url: folderUrl(existingSub.id),
        fileCount: 0,
        existedBefore: true,
      });
      // Only fetch existing children for folders that pre-existed
      const children = await listFolderChildren(existingSub.id);
      const fileMap = new Map();
      for (const child of children) {
        if (child.mimeType !== FOLDER_MIME) {
          fileMap.set(child.name, {
            id: child.id,
            url: fileUrl(child.id),
            size: Number(child.size || 0),
          });
        }
      }
      existingFilesByFolderKey.set(key, fileMap);
    } else {
      const created = await createFolder(name, parentInfo.id);
      createdSubfolders++;
      foldersMap.set(key, {
        key,
        name,
        parentId: parentInfo.id,
        id: created.id,
        url: created.url,
        fileCount: 0,
        existedBefore: false,
      });
      existingFilesByFolderKey.set(key, new Map());
    }

    const done = createdSubfolders + reusedSubfolders;
    if (done % 40 === 0 || done === secondLevelKeys.length) {
      console.log(`  [folders] ${done}/${secondLevelKeys.length} (created: ${createdSubfolders}, reused: ${reusedSubfolders})`);
    }
  });

  // 4. Upload all assets (skipping duplicates already present in their target Drive folder)
  const filesByKey = new Map();
  const failures = [];
  let processed = 0;
  let uploadedCount = 0;
  let skippedCount = 0;
  let checkpointLock = Promise.resolve();

  const triggerCheckpoint = () => {
    const snapshot = buildManifestPayload({
      rootFolder,
      foldersMap,
      filesByKey,
      totalExpected: assets.length,
      failedCount: failures.length,
    });
    checkpointLock = checkpointLock.then(() => writeManifestAtomic(snapshot));
  };

  console.log(`[upload-drive] Uploading ${assets.length} files (concurrency=${UPLOAD_CONCURRENCY})...`);

  await runPool(assets, UPLOAD_CONCURRENCY, async (asset) => {
    const folderKey = String(asset.folderName).replace(/^\/+|\/+$/g, "");
    const folderInfo = foldersMap.get(folderKey);
    const existingMap = existingFilesByFolderKey.get(folderKey) || new Map();
    const existing = existingMap.get(asset.filename);
    const assetKey = `${folderKey}/${asset.filename}`;

    try {
      let driveFileId;
      let driveUrl;
      if (existing) {
        driveFileId = existing.id;
        driveUrl = existing.url;
        skippedCount++;
      } else {
        const res = await uploadFile(asset.localPath, folderInfo.id, asset.mimeType);
        driveFileId = res.id;
        driveUrl = res.url;
        uploadedCount++;
      }

      filesByKey.set(assetKey, {
        localPath: asset.localPath,
        filename: asset.filename,
        workSlug: asset.workSlug ?? null,
        driveFolderId: folderInfo.id,
        driveFileId,
        driveUrl,
        bytes: asset.bytes,
      });
      folderInfo.fileCount++;
    } catch (err) {
      if (err?.isFatal) throw err;
      failures.push({
        assetKey,
        localPath: asset.localPath,
        error: err.message,
      });
      console.error(`[upload-drive] FAILED ${assetKey}: ${err.message}`);
    } finally {
      processed++;
      if (processed % 50 === 0 || processed === assets.length) {
        console.log(
          `  [files] ${processed}/${assets.length} (uploaded: ${uploadedCount}, skipped: ${skippedCount}, failed: ${failures.length})`,
        );
        triggerCheckpoint();
      }
    }
  });

  await checkpointLock;

  const finalPayload = buildManifestPayload({
    rootFolder,
    foldersMap,
    filesByKey,
    totalExpected: assets.length,
    failedCount: failures.length,
  });
  await writeManifestAtomic(finalPayload);

  console.log("[upload-drive] Manifest written to data/drive-manifest.json");
  console.log(
    JSON.stringify(
      {
        rootFolder: finalPayload.rootFolder,
        folderCount: finalPayload.folders.length,
        summary: finalPayload.summary,
        uploadedThisRun: uploadedCount,
        skippedDuplicates: skippedCount,
        failures: failures.slice(0, 10),
      },
      null,
      2,
    ),
  );

  if (failures.length > 0 || finalPayload.summary.totalUploaded !== finalPayload.summary.totalExpected) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[upload-drive] FATAL:", err.message || err);
  process.exit(1);
});
