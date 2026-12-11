-- [INPUT]: 无外部 SQL 依赖；供 scripts/seed-neon.mjs 与 Neon Postgres 执行
-- [OUTPUT]: 定义 works 与双语 work_prompts 核心表结构（含幂等增量列迁移）、查询索引及可选 Neon Auth RLS 策略模板
-- [POS]: db/ 的唯一数据库契约真源，隔离作品公开元数据与独立按需双语提示词存储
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
