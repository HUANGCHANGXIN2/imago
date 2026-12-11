#!/usr/bin/env node
/**
 * [INPUT]: 依赖 @neondatabase/serverless、fs/promises、path；读取 db/schema.sql 与 .env.local/.env 的 DATABASE_URL
 * [OUTPUT]: 幂等执行 db/schema.sql 建表与索引迁移，并打印 works/work_prompts/generation_jobs/prompt_revisions 表状态
 * [POS]: scripts/ 中的纯 DDL 迁移执行器，不修改既有业务行数据，供本地与 CI 安全演进表结构
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import fs from "node:fs/promises";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");
const SCHEMA_PATH = path.join(PROJECT_ROOT, "db", "schema.sql");

async function loadEnvFiles() {
  for (const filename of [".env.local", ".env"]) {
    let content;
    try {
      content = await fs.readFile(path.join(PROJECT_ROOT, filename), "utf8");
    } catch {
      continue;
    }
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;
      let key = line.slice(0, eqIdx).trim();
      if (key.startsWith("export ")) key = key.slice("export ".length).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
      if (process.env[key]) continue;
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}

function splitSqlStatements(sqlText) {
  const cleaned = sqlText
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  return cleaned
    .split(";")
    .map((stmt) => stmt.trim())
    .filter(Boolean);
}

async function main() {
  await loadEnvFiles();
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("DATABASE_URL is not configured.");
    process.exit(1);
  }

  const sql = neon(url);
  const schemaText = await fs.readFile(SCHEMA_PATH, "utf8");
  const statements = splitSqlStatements(schemaText);

  for (const stmt of statements) {
    await sql.query(stmt);
  }

  const [works, prompts, jobs, revisions] = await Promise.all([
    sql`SELECT COUNT(*)::int AS count FROM works`,
    sql`SELECT COUNT(*)::int AS count FROM work_prompts`,
    sql`SELECT COUNT(*)::int AS count FROM generation_jobs`,
    sql`SELECT COUNT(*)::int AS count FROM prompt_revisions`,
  ]);

  console.log(
    JSON.stringify(
      {
        ok: true,
        statementsExecuted: statements.length,
        tables: {
          works: works[0]?.count ?? 0,
          work_prompts: prompts[0]?.count ?? 0,
          generation_jobs: jobs[0]?.count ?? 0,
          prompt_revisions: revisions[0]?.count ?? 0,
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
