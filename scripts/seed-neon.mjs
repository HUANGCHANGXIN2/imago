#!/usr/bin/env node
/**
 * [INPUT]: 依赖 @neondatabase/serverless 与 Node.js fs/promises、path；读取 db/schema.sql、data/works.json、data/drive-manifest.json 及可选 .env.local/.env
 * [OUTPUT]: 幂等执行数据库建表与增量列迁移，批量 Upsert works 与双语 work_prompts（prompt_text/prompt_zh/prompt_en/prompt_source）；支持 --dry-run 离线全量校验
 * [POS]: scripts/ 中的 Neon Postgres 数据灌库脚本，将本地结构化作品与双语提示词数据同步至远端数据库
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import fs from "node:fs/promises";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");
const SCHEMA_PATH = path.join(PROJECT_ROOT, "db", "schema.sql");
const WORKS_JSON_PATH = path.join(PROJECT_ROOT, "data", "works.json");
const DRIVE_MANIFEST_PATH = path.join(PROJECT_ROOT, "data", "drive-manifest.json");

const DRY_RUN = process.argv.includes("--dry-run");
const BATCH_SIZE = Number(process.env.SEED_BATCH_SIZE || 25);

/**
 * Load .env.local then .env into process.env without overriding existing env vars.
 * Never logs any secret values.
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

/**
 * Split schema.sql into individual executable SQL statements while stripping comments.
 */
function parseSqlStatements(sqlText) {
  const withoutLineComments = sqlText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      return trimmed.startsWith("--") ? "" : line;
    })
    .join("\n");

  const statements = withoutLineComments
    .split(";")
    .map((stmt) => stmt.trim())
    .filter(Boolean);

  return statements;
}

function validateSchemaSql(sqlText, statements) {
  if (statements.length < 5) {
    throw new Error(`Expected at least 5 DDL statements in db/schema.sql, got ${statements.length}`);
  }

  // Verify balanced parentheses in executable SQL
  let depth = 0;
  for (const ch of statements.join(";\n")) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (depth < 0) {
      throw new Error("Unbalanced parentheses detected in db/schema.sql");
    }
  }
  if (depth !== 0) {
    throw new Error(`Unclosed parentheses in db/schema.sql (depth=${depth})`);
  }

  const requiredPatterns = [
    { name: "works table", re: /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+works\b/i },
    { name: "work_prompts table", re: /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+work_prompts\b/i },
    { name: "work_prompts.prompt_zh migration", re: /ALTER\s+TABLE\s+work_prompts\s+ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+prompt_zh\b/i },
    { name: "work_prompts.prompt_en migration", re: /ALTER\s+TABLE\s+work_prompts\s+ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+prompt_en\b/i },
    { name: "work_prompts.prompt_source migration", re: /ALTER\s+TABLE\s+work_prompts\s+ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+prompt_source\b/i },
    { name: "tags GIN index", re: /CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+\S+\s+ON\s+works\s+USING\s+GIN\s*\(\s*tags\s*\)/i },
    { name: "(is_video, sort_order) index", re: /CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+\S+\s+ON\s+works\s*\(\s*is_video\s*,\s*sort_order\s*\)/i },
    { name: "(has_prompt, sort_order) index", re: /CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+\S+\s+ON\s+works\s*\(\s*has_prompt\s*,\s*sort_order\s*\)/i },
  ];

  for (const check of requiredPatterns) {
    if (!check.re.test(sqlText)) {
      throw new Error(`db/schema.sql is missing required DDL: ${check.name}`);
    }
  }
}

async function loadDriveFolderUrlMap() {
  const map = new Map();
  let raw;
  try {
    raw = await fs.readFile(DRIVE_MANIFEST_PATH, "utf8");
  } catch {
    return map;
  }

  const manifest = JSON.parse(raw);
  const folders = Array.isArray(manifest?.folders) ? manifest.folders : [];
  for (const folder of folders) {
    if (typeof folder?.key === "string" && folder.key.startsWith("works/") && typeof folder?.url === "string") {
      const slug = folder.key.slice("works/".length);
      map.set(slug, folder.url);
    }
  }
  return map;
}

const BANNED_CONTENT_PATTERN = /selin|alexvhyn|x\.com/i;

const TITLE_NORMALIZATIONS = [
  [/Selin驾到，好像有点久没用Selin做模了/gi, "久违出镜，好像有点久没用她做模了"],
  [/邻家Selin/gi, "邻家少女"],
  [/Selin的一天/gi, "她的一天"],
  [/港姐Selin\.?/gi, "复古港风人像"],
];

function sanitizeTitleText(raw) {
  if (typeof raw !== "string" || !raw) return "";
  let out = raw;
  for (const [pattern, replacement] of TITLE_NORMALIZATIONS) {
    out = out.replace(pattern, replacement);
  }
  // Context-aware generic fallback if future records include the brand name
  if (/selin/i.test(out)) {
    const hasCjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(out);
    out = out.replace(/\b(?:Alex\s*[·•-]\s*)?Selin\b/gi, hasCjk ? "她" : "subject");
    out = out.replace(/Selin/gi, hasCjk ? "她" : "subject");
  }
  return out.replace(/\s{2,}/g, " ").trim();
}

function sanitizePromptText(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let out = trimmed
    // Remove standalone tag ", Selin," cleanly in comma-separated English prompt lists
    .replace(/,\s*Selin\s*,/gi, ", ")
    // Remove appositive name after subject noun phrase (e.g. "East Asian girl Selin,")
    .replace(/\b((?:East Asian\s+)?(?:girl|woman|model))\s+Selin\b/gi, "$1")
    // Clean any leading/trailing tag occurrence
    .replace(/^\s*Selin\s*,\s*/i, "")
    .replace(/,\s*Selin\s*$/i, "");

  if (/selin/i.test(out)) {
    const hasCjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(out);
    out = out.replace(/\b(?:Alex\s*[·•-]\s*)?Selin\b/gi, hasCjk ? "人像主体" : "subject");
    out = out.replace(/Selin/gi, hasCjk ? "人像主体" : "subject");
  }
  return out.replace(/[^\S\r\n]{2,}/g, " ").trim();
}

function sanitizeMediaItems(media) {
  if (!Array.isArray(media)) return [];
  return media.map((m) => ({
    index: m.index,
    mediaType: m.mediaType === "video" ? "video" : "image",
    localPath: m.localPath ?? "",
    thumbPath: m.thumbPath ?? m.localPath ?? "",
    width: Number.isFinite(Number(m.width)) ? Number(m.width) : undefined,
    height: Number.isFinite(Number(m.height)) ? Number(m.height) : undefined,
    alt: sanitizeTitleText(typeof m.alt === "string" ? m.alt : ""),
    caption: sanitizeTitleText(typeof m.caption === "string" ? m.caption : ""),
  }));
}

function assertCleanNormalizedRecords(workRows, promptRows) {
  const violations = [];
  for (const w of workRows) {
    if (BANNED_CONTENT_PATTERN.test(w.title)) {
      violations.push(`works.title (${w.slug})`);
    }
    if (BANNED_CONTENT_PATTERN.test(w.display_title)) {
      violations.push(`works.display_title (${w.slug})`);
    }
    if (BANNED_CONTENT_PATTERN.test(w.imagesJson)) {
      violations.push(`works.images (${w.slug})`);
    }
  }
  for (const p of promptRows) {
    if (BANNED_CONTENT_PATTERN.test(p.prompt_text)) {
      violations.push(`work_prompts.prompt_text (${p.work_slug})`);
    }
    if (p.prompt_zh && BANNED_CONTENT_PATTERN.test(p.prompt_zh)) {
      violations.push(`work_prompts.prompt_zh (${p.work_slug})`);
    }
    if (p.prompt_en && BANNED_CONTENT_PATTERN.test(p.prompt_en)) {
      violations.push(`work_prompts.prompt_en (${p.work_slug})`);
    }
  }
  if (violations.length > 0) {
    throw new Error(`Post-normalization residue check failed on ${violations.length} field(s): ${violations.slice(0, 10).join(", ")}`);
  }
}

function normalizeRecords(worksPayload, driveUrlBySlug) {
  const works = Array.isArray(worksPayload?.works) ? worksPayload.works : [];
  if (works.length === 0) {
    throw new Error("data/works.json contains no works");
  }

  const seenSlugs = new Set();
  const seenIds = new Set();
  const workRows = [];
  const promptRows = [];
  let sanitizedTitles = 0;
  let sanitizedPrompts = 0;

  for (let i = 0; i < works.length; i++) {
    const w = works[i];
    if (!w.slug || typeof w.slug !== "string") {
      throw new Error(`Work at index ${i} is missing a valid slug`);
    }
    if (!w.id || typeof w.id !== "string") {
      throw new Error(`Work ${w.slug} is missing a valid id`);
    }
    if (seenSlugs.has(w.slug)) {
      throw new Error(`Duplicate work slug detected: ${w.slug}`);
    }
    if (seenIds.has(w.id)) {
      throw new Error(`Duplicate work id detected: ${w.id}`);
    }
    seenSlugs.add(w.slug);
    seenIds.add(w.id);

    const no = Number(w.no);
    if (!Number.isInteger(no)) {
      throw new Error(`Work ${w.slug} has non-integer no: ${w.no}`);
    }
    if (!w.coverImage || typeof w.coverImage !== "string") {
      throw new Error(`Work ${w.slug} is missing coverImage`);
    }

    const tags = Array.isArray(w.tags) ? w.tags.filter((t) => typeof t === "string") : [];
    const rawPrompt = typeof w.prompt === "string" && w.prompt.trim().length > 0 ? w.prompt : null;
    const rawPromptZh = typeof w.promptZh === "string" && w.promptZh.trim().length > 0 ? w.promptZh : null;
    const rawPromptEn = typeof w.promptEn === "string" && w.promptEn.trim().length > 0 ? w.promptEn : null;

    const promptZh = rawPromptZh ? sanitizePromptText(rawPromptZh) : null;
    const promptEn = rawPromptEn ? sanitizePromptText(rawPromptEn) : null;
    const legacyPrompt = rawPrompt ? sanitizePromptText(rawPrompt) : null;
    const promptText = promptZh || promptEn || legacyPrompt;

    if (
      (rawPrompt && legacyPrompt !== rawPrompt.trim()) ||
      (rawPromptZh && promptZh !== rawPromptZh.trim()) ||
      (rawPromptEn && promptEn !== rawPromptEn.trim())
    ) {
      sanitizedPrompts++;
    }

    const hasPrompt = Boolean(w.hasPrompt && promptText);
    if (Boolean(w.hasPrompt) !== hasPrompt) {
      throw new Error(`Work ${w.slug} has inconsistent hasPrompt/prompt state`);
    }

    let promptSource = "original";
    if (w.promptSource !== undefined && w.promptSource !== null) {
      if (w.promptSource !== "original" && w.promptSource !== "inferred") {
        throw new Error(`Work ${w.slug} has invalid promptSource: ${w.promptSource}`);
      }
      promptSource = w.promptSource;
    }

    const rawTitle = typeof w.title === "string" ? w.title : "";
    const cleanTitle = sanitizeTitleText(rawTitle);
    if (cleanTitle !== rawTitle) {
      sanitizedTitles++;
    }
    const rawDisplayTitle = typeof w.displayTitle === "string" ? w.displayTitle : (rawTitle || w.slug);
    const cleanDisplayTitle = sanitizeTitleText(rawDisplayTitle) || w.slug;

    const images = sanitizeMediaItems(w.media);
    const driveFolderUrl = driveUrlBySlug.get(w.slug) ?? null;

    workRows.push({
      slug: w.slug,
      id: w.id,
      no,
      date: typeof w.date === "string" ? w.date : "",
      title: cleanTitle,
      display_title: cleanDisplayTitle,
      tags,
      has_prompt: hasPrompt,
      is_video: Boolean(w.isVideo),
      video_path: typeof w.videoUrl === "string" && w.videoUrl.length > 0 ? w.videoUrl : null,
      detail_url: typeof w.detailUrl === "string" && w.detailUrl.trim().length > 0 ? w.detailUrl.trim() : null,
      cover_path: w.coverImage,
      cover_width: Number.isFinite(Number(w.coverWidth)) ? Number(w.coverWidth) : null,
      cover_height: Number.isFinite(Number(w.coverHeight)) ? Number(w.coverHeight) : null,
      image_count: Number.isFinite(Number(w.imageCount)) ? Number(w.imageCount) : images.length,
      imagesJson: JSON.stringify(images),
      drive_folder_url: driveFolderUrl,
      sort_order: i,
    });

    if (hasPrompt && promptText) {
      promptRows.push({
        work_slug: w.slug,
        prompt_text: promptText,
        prompt_zh: promptZh,
        prompt_en: promptEn,
        prompt_source: promptSource,
        access_tier: "public",
      });
    }
  }

  assertCleanNormalizedRecords(workRows, promptRows);
  return { workRows, promptRows, sanitizedTitles, sanitizedPrompts };
}

const UPSERT_WORK_SQL = `
  INSERT INTO works (
    slug, id, no, date, title, display_title, tags,
    has_prompt, is_video, video_path, detail_url,
    cover_path, cover_width, cover_height, image_count,
    images, drive_folder_url, sort_order, updated_at
  ) VALUES (
    $1, $2, $3, $4, $5, $6, $7::text[],
    $8, $9, $10, $11,
    $12, $13, $14, $15,
    $16::jsonb, $17, $18, NOW()
  )
  ON CONFLICT (slug) DO UPDATE SET
    id = EXCLUDED.id,
    no = EXCLUDED.no,
    date = EXCLUDED.date,
    title = EXCLUDED.title,
    display_title = EXCLUDED.display_title,
    tags = EXCLUDED.tags,
    has_prompt = EXCLUDED.has_prompt,
    is_video = EXCLUDED.is_video,
    video_path = EXCLUDED.video_path,
    detail_url = EXCLUDED.detail_url,
    cover_path = EXCLUDED.cover_path,
    cover_width = EXCLUDED.cover_width,
    cover_height = EXCLUDED.cover_height,
    image_count = EXCLUDED.image_count,
    images = EXCLUDED.images,
    drive_folder_url = EXCLUDED.drive_folder_url,
    sort_order = EXCLUDED.sort_order,
    updated_at = NOW()
`;

const UPSERT_PROMPT_SQL = `
  INSERT INTO work_prompts (
    work_slug, prompt_text, prompt_zh, prompt_en, prompt_source, access_tier, updated_at
  ) VALUES (
    $1, $2, $3, $4, $5, $6, NOW()
  )
  ON CONFLICT (work_slug) DO UPDATE SET
    prompt_text = EXCLUDED.prompt_text,
    prompt_zh = EXCLUDED.prompt_zh,
    prompt_en = EXCLUDED.prompt_en,
    prompt_source = EXCLUDED.prompt_source,
    updated_at = NOW()
`;

async function seedLive(statements, workRows, promptRows) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set. Configure .env.local/.env or pass --dry-run for offline validation.");
  }

  const sql = neon(databaseUrl);

  console.log(`[seed-neon] Applying ${statements.length} DDL statements from db/schema.sql...`);
  for (const stmt of statements) {
    await sql.query(stmt);
  }

  console.log(`[seed-neon] Upserting ${workRows.length} works (batch size=${BATCH_SIZE})...`);
  for (let start = 0; start < workRows.length; start += BATCH_SIZE) {
    const batch = workRows.slice(start, start + BATCH_SIZE);
    await sql.transaction(
      batch.map((r) =>
        sql.query(UPSERT_WORK_SQL, [
          r.slug,
          r.id,
          r.no,
          r.date,
          r.title,
          r.display_title,
          r.tags,
          r.has_prompt,
          r.is_video,
          r.video_path,
          r.detail_url,
          r.cover_path,
          r.cover_width,
          r.cover_height,
          r.image_count,
          r.imagesJson,
          r.drive_folder_url,
          r.sort_order,
        ]),
      ),
    );
  }

  console.log(`[seed-neon] Upserting ${promptRows.length} prompts...`);
  for (let start = 0; start < promptRows.length; start += BATCH_SIZE) {
    const batch = promptRows.slice(start, start + BATCH_SIZE);
    await sql.transaction(
      batch.map((p) =>
        sql.query(UPSERT_PROMPT_SQL, [
          p.work_slug,
          p.prompt_text,
          p.prompt_zh,
          p.prompt_en,
          p.prompt_source,
          p.access_tier,
        ]),
      ),
    );
  }

  // Keep work_prompts consistent if a work previously had a prompt removed
  await sql.query(`
    DELETE FROM work_prompts
    WHERE work_slug IN (SELECT slug FROM works WHERE has_prompt = FALSE)
  `);

  const [worksCountRow] = await sql.query("SELECT COUNT(*)::int AS count FROM works");
  const [promptsCountRow] = await sql.query("SELECT COUNT(*)::int AS count FROM work_prompts");
  const [driveLinkedRow] = await sql.query(
    "SELECT COUNT(*)::int AS count FROM works WHERE drive_folder_url IS NOT NULL",
  );
  const [detailUrlCountRow] = await sql.query(
    "SELECT COUNT(*)::int AS count FROM works WHERE detail_url IS NOT NULL AND detail_url <> ''",
  );
  const [videoCountRow] = await sql.query("SELECT COUNT(*)::int AS count FROM works WHERE is_video = TRUE");
  const [worksResidueRow] = await sql.query(`
    SELECT COUNT(*)::int AS count FROM works
    WHERE title ~* 'selin|alexvhyn|x\\.com'
       OR display_title ~* 'selin|alexvhyn|x\\.com'
       OR images::text ~* 'selin|alexvhyn|x\\.com'
  `);
  const [promptsResidueRow] = await sql.query(`
    SELECT COUNT(*)::int AS count FROM work_prompts
    WHERE prompt_text ~* 'selin|alexvhyn|x\\.com'
       OR COALESCE(prompt_zh, '') ~* 'selin|alexvhyn|x\\.com'
       OR COALESCE(prompt_en, '') ~* 'selin|alexvhyn|x\\.com'
  `);
  const [bilingualPromptsRow] = await sql.query(`
    SELECT COUNT(*)::int AS count FROM work_prompts
    WHERE prompt_zh IS NOT NULL AND prompt_en IS NOT NULL
  `);

  return {
    worksInDb: worksCountRow?.count ?? 0,
    detailUrlPopulated: detailUrlCountRow?.count ?? 0,
    promptsInDb: promptsCountRow?.count ?? 0,
    bilingualPromptsInDb: bilingualPromptsRow?.count ?? 0,
    driveLinkedInDb: driveLinkedRow?.count ?? 0,
    videosInDb: videoCountRow?.count ?? 0,
    worksResidueRows: worksResidueRow?.count ?? 0,
    promptsResidueRows: promptsResidueRow?.count ?? 0,
  };
}

async function main() {
  const loadedEnvFiles = await loadEnvFiles();
  const [schemaSql, worksRaw, driveUrlBySlug] = await Promise.all([
    fs.readFile(SCHEMA_PATH, "utf8"),
    fs.readFile(WORKS_JSON_PATH, "utf8"),
    loadDriveFolderUrlMap(),
  ]);

  const statements = parseSqlStatements(schemaSql);
  validateSchemaSql(schemaSql, statements);

  const worksPayload = JSON.parse(worksRaw);
  const { workRows, promptRows, sanitizedTitles, sanitizedPrompts } = normalizeRecords(worksPayload, driveUrlBySlug);

  const driveLinkedCount = workRows.filter((r) => Boolean(r.drive_folder_url)).length;
  const detailUrlCount = workRows.filter((r) => Boolean(r.detail_url)).length;
  const videoCount = workRows.filter((r) => r.is_video).length;
  const bilingualPromptCount = promptRows.filter((p) => Boolean(p.prompt_zh && p.prompt_en)).length;
  const originalPromptCount = promptRows.filter((p) => p.prompt_source === "original").length;
  const inferredPromptCount = promptRows.filter((p) => p.prompt_source === "inferred").length;

  if (DRY_RUN) {
    console.log("[seed-neon] DRY RUN PASSED — schema, payloads, and zero-residue normalization validated offline.");
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          envFilesChecked: loadedEnvFiles,
          databaseUrlConfigured: Boolean(process.env.DATABASE_URL),
          ddlStatements: statements.length,
          worksValidated: workRows.length,
          detailUrlPopulated: detailUrlCount,
          photoWorks: workRows.length - videoCount,
          videoWorks: videoCount,
          promptsValidated: promptRows.length,
          bilingualPrompts: bilingualPromptCount,
          originalPrompts: originalPromptCount,
          inferredPrompts: inferredPromptCount,
          driveFolderUrlsMatched: driveLinkedCount,
          sanitizedTitles,
          sanitizedPrompts,
          residueMatchesAfterNormalization: 0,
          sampleSlug: workRows[0]?.slug ?? null,
        },
        null,
        2,
      ),
    );
    return;
  }

  const dbStats = await seedLive(statements, workRows, promptRows);
  console.log("[seed-neon] LIVE SEED COMPLETE.");
  console.log(
    JSON.stringify(
      {
        mode: "live",
        envFilesLoaded: loadedEnvFiles,
        ddlStatementsApplied: statements.length,
        worksExpected: workRows.length,
        promptsExpected: promptRows.length,
        sanitizedTitles,
        sanitizedPrompts,
        ...dbStats,
      },
      null,
      2,
    ),
  );

  if (
    dbStats.worksInDb !== workRows.length ||
    dbStats.promptsInDb !== promptRows.length ||
    dbStats.worksResidueRows !== 0 ||
    dbStats.promptsResidueRows !== 0
  ) {
    throw new Error(
      `Post-seed verification failed: works=${dbStats.worksInDb}/${workRows.length}, prompts=${dbStats.promptsInDb}/${promptRows.length}, worksResidue=${dbStats.worksResidueRows}, promptsResidue=${dbStats.promptsResidueRows}`,
    );
  }
}

main().catch((err) => {
  console.error("[seed-neon] FATAL:", err.message || err);
  process.exit(1);
});
