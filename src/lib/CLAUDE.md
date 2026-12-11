module: src/lib/
level: L2
parent: src/CLAUDE.md
members:
  utils.ts: Tailwind class merging helper combining clsx and tailwind-merge
  i18n.ts: Self-contained 4-language (zh/en/ja/ko) IMAGO editorial UI dictionary and language metadata
  studio-i18n.ts: Self-contained 4-language (zh/en/ja/ko) IMAGO creation workbench dictionary
  cdn.ts: NEXT_PUBLIC_CDN_BASE_URL resolver mapping /assets/... cleanly between local public/assets and R2/S3 CDN
  r2-storage.ts: S3-compatible Cloudflare R2 uploader and remote media persister with transparent local public/assets fallback
  db.ts: @neondatabase/serverless SQL client factory and withNeonRetry exponential-backoff wrapper for transient TLS/socket resets
  data-source.ts: Dual-mode Neon Postgres (60s TTL catalog cache + inflight dedupe + LQIP injection + live bilingual prompt queries with pre-migration fallback) / local data/works.json repository
  generation-store.ts: Dual-mode Neon Postgres / local JSON persistence repository for generation_jobs and prompt_revisions
  ai/: Pluggable multi-provider AI model registry, bilingual prompt optimizer, image/video provider adapters, and async job runner
protocol: 变更时更新此头部，然后检查 CLAUDE.md
