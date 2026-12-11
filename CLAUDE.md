project: IMAGO - Minimalist monochrome Next.js visual studio and prompt platform backed by Neon Postgres and Cloudflare R2 CDN
stack: Next.js 15 (App Router) + React 19 + TypeScript 5 + Tailwind CSS v4 + shadcn/ui (Radix) + Motion + Neon Postgres + Cloudflare R2/S3
directory:
  src/: Next.js App Router pages, API route handlers, IMAGO monochrome shadcn/ui studio components, dual-mode data layer, i18n, and TypeScript contracts (4 subdirectories: app/, components/, lib/, types/)
  db/: PostgreSQL schema DDL and indexes for works, work_prompts, generation_jobs, and prompt_revisions tables
  docs/: Prompt engineering playbooks and visual-craft analysis documentation
  data/: Archive JSON payloads, asset/Drive/CDN manifests, and reference captures
  public/: Local static asset mirror served at /assets/ when NEXT_PUBLIC_CDN_BASE_URL is unset
  scripts/: Archive crawler, Google Drive uploader, Neon schema migrator & seeder, and R2/S3 CDN synchronizer
config:
  package.json: Dependencies and scripts (dev, build, start, typecheck, db:migrate, db:seed, cdn:sync)
  next.config.ts: Next.js configuration with unoptimized images for direct local/CDN delivery
  tsconfig.json: Strict TypeScript configuration with Next.js plugin and @/* path alias
  postcss.config.mjs: Tailwind CSS v4 PostCSS plugin configuration
  components.json: shadcn/ui New York Zinc registry and alias configuration
  neon.ts: Neon CLI project and branch lifecycle configuration
  .env.example: Environment variable template for Neon DATABASE_URL, R2/S3 CDN, and optional multi-provider AI keys
