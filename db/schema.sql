-- [INPUT]: 无外部 SQL 依赖；供 scripts/seed-neon.mjs 与 Neon Postgres 执行
-- [OUTPUT]: 定义 works、work_prompts、generation_jobs 与 prompt_revisions 核心表结构（含幂等迁移）、查询索引及可选 Neon Auth RLS 策略模板
-- [POS]: db/ 的唯一数据库契约真源，隔离画廊作品元数据、双语提示词与工作台异步生成任务/提示词演化记录
-- [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md

CREATE TABLE IF NOT EXISTS works (
  slug TEXT PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  no INTEGER NOT NULL,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  display_title TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  has_prompt BOOLEAN NOT NULL DEFAULT FALSE,
  is_video BOOLEAN NOT NULL DEFAULT FALSE,
  video_path TEXT,
  detail_url TEXT,
  cover_path TEXT NOT NULL,
  cover_width INTEGER,
  cover_height INTEGER,
  image_count INTEGER NOT NULL DEFAULT 0,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  drive_folder_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS work_prompts (
  work_slug TEXT PRIMARY KEY REFERENCES works(slug) ON DELETE CASCADE,
  prompt_text TEXT NOT NULL,
  prompt_zh TEXT,
  prompt_en TEXT,
  prompt_source TEXT NOT NULL DEFAULT 'original',
  access_tier TEXT NOT NULL DEFAULT 'public',
  copy_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE work_prompts ADD COLUMN IF NOT EXISTS prompt_zh TEXT;
ALTER TABLE work_prompts ADD COLUMN IF NOT EXISTS prompt_en TEXT;
ALTER TABLE work_prompts ADD COLUMN IF NOT EXISTS prompt_source TEXT NOT NULL DEFAULT 'original';

CREATE INDEX IF NOT EXISTS idx_works_tags_gin
  ON works USING GIN (tags);

CREATE INDEX IF NOT EXISTS idx_works_video_sort
  ON works (is_video, sort_order);

CREATE INDEX IF NOT EXISTS idx_works_prompt_sort
  ON works (has_prompt, sort_order);

CREATE INDEX IF NOT EXISTS idx_works_sort_order
  ON works (sort_order);

-- ============================================================================
-- IMAGO Workbench: Async Generation Jobs & Prompt Optimization Revisions
-- ============================================================================
CREATE TABLE IF NOT EXISTS generation_jobs (
  id TEXT PRIMARY KEY,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  provider TEXT NOT NULL DEFAULT 'sandbox',
  model TEXT NOT NULL,
  prompt_raw TEXT NOT NULL,
  prompt_optimized TEXT,
  params_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'succeeded', 'failed')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  external_task_id TEXT,
  output_assets_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT,
  parent_job_id TEXT REFERENCES generation_jobs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS prompt_revisions (
  id TEXT PRIMARY KEY,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  style_preset TEXT NOT NULL DEFAULT 'editorial',
  provider TEXT NOT NULL DEFAULT 'sandbox',
  model TEXT NOT NULL,
  prompt_raw TEXT NOT NULL,
  prompt_zh TEXT NOT NULL,
  prompt_en TEXT NOT NULL,
  rationale TEXT,
  source_work_slug TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_jobs_created_at
  ON generation_jobs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_generation_jobs_status
  ON generation_jobs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_generation_jobs_media_type
  ON generation_jobs (media_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_prompt_revisions_created_at
  ON prompt_revisions (created_at DESC);

-- ============================================================================
-- Optional Neon Auth / Data API Row-Level Security (RLS) Template
-- Uncomment and execute when enabling direct Neon Data API or tiered prompt gating.
-- ============================================================================
-- ALTER TABLE works ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE work_prompts ENABLE ROW LEVEL SECURITY;
--
-- -- Public catalog read access for all portfolio works
-- DROP POLICY IF EXISTS works_public_read ON works;
-- CREATE POLICY works_public_read
--   ON works
--   FOR SELECT
--   TO anon, authenticated
--   USING (true);
--
-- -- Tiered prompt read access: public prompts open to all; member/pro prompts require Neon Auth session
-- DROP POLICY IF EXISTS work_prompts_tiered_read ON work_prompts;
-- CREATE POLICY work_prompts_tiered_read
--   ON work_prompts
--   FOR SELECT
--   TO anon, authenticated
--   USING (
--     access_tier = 'public'
--     OR (access_tier IN ('member', 'pro') AND auth.user_id() IS NOT NULL)
--   );
--
-- -- Allow authenticated service/admin role to manage catalog & prompt records
-- DROP POLICY IF EXISTS works_admin_write ON works;
-- CREATE POLICY works_admin_write
--   ON works
--   FOR ALL
--   TO authenticated
--   USING (auth.jwt() ->> 'role' = 'admin')
--   WITH CHECK (auth.jwt() ->> 'role' = 'admin');
--
-- DROP POLICY IF EXISTS work_prompts_admin_write ON work_prompts;
-- CREATE POLICY work_prompts_admin_write
--   ON work_prompts
--   FOR ALL
--   TO authenticated
--   USING (auth.jwt() ->> 'role' = 'admin')
--   WITH CHECK (auth.jwt() ->> 'role' = 'admin');
