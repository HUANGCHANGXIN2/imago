#!/usr/bin/env node
/**
 * [INPUT]: 依赖 Node.js fs/promises、path；读取 data/works.json 与 data/prompts-shards/ 下的 8 份双语提示词分片 JSON
 * [OUTPUT]: 校验 242 条作品全覆盖、双语非空、来源枚举与零占位符后，原子合并写入 data/works.json；支持 --dry-run
 * [POS]: scripts/ 中的双语提示词分片合并与数据完整性门禁脚本，衔接分片生产与主数据真源
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import fs from "node:fs/promises";
import path from "node:path";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");
const WORKS_JSON_PATH = path.join(PROJECT_ROOT, "data", "works.json");
const SHARDS_DIR = path.join(PROJECT_ROOT, "data", "prompts-shards");

const SHARD_FILES = [
  "existing-47.json",
  "img-batch-1.json",
  "img-batch-2.json",
  "img-batch-3.json",
  "img-batch-4.json",
  "img-batch-5.json",
  "vid-batch-1.json",
  "vid-batch-2.json",
];

const VALID_SOURCES = new Set(["original", "inferred"]);
const CJK_PATTERN = /[\u4e00-\u9fff]/;
const ENGLISH_WORD_PATTERN = /[A-Za-z]{3,}/;
const PLACEHOLDER_PATTERNS = [
  /\b(?:TODO|TBD|FIXME|PLACEHOLDER)\b/i,
  /^\s*\.{3,}\s*$/,
  /\.{3,}\s*$/,
  /\[(?:todo|tbd|placeholder|insert[^\]]*)\]/i,
  /待补充|占位符/,
];

const DRY_RUN = process.argv.includes("--dry-run");

function validatePromptEntry(slug, entry, shardName) {
  const errors = [];
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return [`${shardName} -> ${slug}: entry must be a JSON object`];
  }

  const promptZh = typeof entry.promptZh === "string" ? entry.promptZh.trim() : "";
  const promptEn = typeof entry.promptEn === "string" ? entry.promptEn.trim() : "";
  const promptSource = entry.promptSource;

  if (!promptZh || promptZh.length < 10) {
    errors.push(`${shardName} -> ${slug}: promptZh is empty or too short (${promptZh.length} chars)`);
  } else if (!CJK_PATTERN.test(promptZh)) {
    errors.push(`${shardName} -> ${slug}: promptZh contains no Chinese characters`);
  }

  if (!promptEn || promptEn.length < 15) {
    errors.push(`${shardName} -> ${slug}: promptEn is empty or too short (${promptEn.length} chars)`);
  } else if (!ENGLISH_WORD_PATTERN.test(promptEn)) {
    errors.push(`${shardName} -> ${slug}: promptEn contains no English words`);
  }

  if (!VALID_SOURCES.has(promptSource)) {
    errors.push(`${shardName} -> ${slug}: invalid promptSource "${String(promptSource)}"`);
  }

  const expectedSource = shardName === "existing-47.json" ? "original" : "inferred";
  if (VALID_SOURCES.has(promptSource) && promptSource !== expectedSource) {
    errors.push(
      `${shardName} -> ${slug}: expected promptSource="${expectedSource}", got "${promptSource}"`,
    );
  }

  for (const pattern of PLACEHOLDER_PATTERNS) {
    if (pattern.test(promptZh)) {
      errors.push(`${shardName} -> ${slug}: promptZh matched placeholder pattern ${pattern}`);
    }
    if (pattern.test(promptEn)) {
      errors.push(`${shardName} -> ${slug}: promptEn matched placeholder pattern ${pattern}`);
    }
  }

  return errors;
}

async function loadAllShards() {
  const merged = new Map();
  const shardCounts = {};
  const errors = [];

  for (const filename of SHARD_FILES) {
    const filePath = path.join(SHARDS_DIR, filename);
    let raw;
    try {
      raw = await fs.readFile(filePath, "utf8");
    } catch (err) {
      errors.push(`Missing shard file: data/prompts-shards/${filename} (${err.code || err.message})`);
      continue;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      errors.push(`Invalid JSON in data/prompts-shards/${filename}: ${err.message}`);
      continue;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      errors.push(`Shard ${filename} must export a top-level JSON object keyed by slug`);
      continue;
    }

    const entries = Object.entries(parsed);
    shardCounts[filename] = entries.length;

    for (const [slug, entry] of entries) {
      if (merged.has(slug)) {
        const prevShard = merged.get(slug).shardName;
        errors.push(`Duplicate slug "${slug}" found in both ${prevShard} and ${filename}`);
        continue;
      }

      const entryErrors = validatePromptEntry(slug, entry, filename);
      if (entryErrors.length > 0) {
        errors.push(...entryErrors);
        continue;
      }

      merged.set(slug, {
        shardName: filename,
        promptZh: entry.promptZh.trim(),
        promptEn: entry.promptEn.trim(),
        promptSource: entry.promptSource,
      });
    }
  }

  return { merged, shardCounts, errors };
}

async function main() {
  const worksRaw = await fs.readFile(WORKS_JSON_PATH, "utf8");
  const payload = JSON.parse(worksRaw);
  const works = Array.isArray(payload?.works) ? payload.works : [];

  if (works.length === 0) {
    throw new Error("data/works.json contains no works");
  }

  const workSlugSet = new Set(works.map((w) => w.slug));
  const { merged, shardCounts, errors } = await loadAllShards();

  // Check unknown slugs in shards
  for (const [slug, item] of merged.entries()) {
    if (!workSlugSet.has(slug)) {
      errors.push(`Unknown slug "${slug}" in ${item.shardName} (not found in data/works.json)`);
    }
  }

  // Check missing slugs in works.json
  const missingSlugs = [];
  for (const w of works) {
    if (!merged.has(w.slug)) {
      missingSlugs.push(w.slug);
    }
  }
  if (missingSlugs.length > 0) {
    errors.push(
      `Missing ${missingSlugs.length}/${works.length} work slug(s) across shards: ${missingSlugs.slice(0, 10).join(", ")}${missingSlugs.length > 10 ? " ..." : ""}`,
    );
  }

  if (errors.length > 0) {
    console.error(`[merge-prompts] Validation failed with ${errors.length} error(s):`);
    for (const err of errors.slice(0, 40)) {
      console.error(`  - ${err}`);
    }
    if (errors.length > 40) {
      console.error(`  ... and ${errors.length - 40} more error(s)`);
    }
    process.exit(1);
  }

  let originalCount = 0;
  let inferredCount = 0;
  let videoPromptCount = 0;
  let photoPromptCount = 0;

  const updatedWorks = works.map((w) => {
    const entry = merged.get(w.slug);
    if (entry.promptSource === "original") originalCount++;
    else inferredCount++;

    if (w.isVideo) videoPromptCount++;
    else photoPromptCount++;

    return {
      ...w,
      hasPrompt: true,
      prompt: entry.promptZh,
      promptZh: entry.promptZh,
      promptEn: entry.promptEn,
      promptSource: entry.promptSource,
    };
  });

  const updatedPayload = {
    ...payload,
    updated: new Date().toISOString(),
    totalWorks: updatedWorks.length,
    counts: {
      ...(payload.counts || {}),
      photoSets: photoPromptCount,
      videoSets: videoPromptCount,
      withPrompt: updatedWorks.length,
      withoutPrompt: 0,
      originalPrompts: originalCount,
      inferredPrompts: inferredCount,
    },
    works: updatedWorks,
  };

  if (!DRY_RUN) {
    const serialized = `${JSON.stringify(updatedPayload, null, 2)}\n`;
    const tmpPath = `${WORKS_JSON_PATH}.tmp`;
    await fs.writeFile(tmpPath, serialized, "utf8");
    // Re-read & parse before atomic swap to guarantee valid JSON on disk
    const reparsed = JSON.parse(await fs.readFile(tmpPath, "utf8"));
    if (!Array.isArray(reparsed.works) || reparsed.works.length !== works.length) {
      throw new Error("Post-write verification failed on temporary works.json");
    }
    await fs.rename(tmpPath, WORKS_JSON_PATH);
  }

  console.log(
    JSON.stringify(
      {
        status: DRY_RUN ? "dry-run-ok" : "merged",
        totalWorks: updatedWorks.length,
        withPrompt: updatedWorks.length,
        withoutPrompt: 0,
        photoPrompts: photoPromptCount,
        videoPrompts: videoPromptCount,
        originalPrompts: originalCount,
        inferredPrompts: inferredCount,
        shardCounts,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("[merge-prompts] FATAL:", err.message || err);
  process.exit(1);
});
