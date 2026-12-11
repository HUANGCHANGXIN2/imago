module: src/lib/
level: L2
parent: src/CLAUDE.md
members:
  utils.ts: Tailwind class merging helper combining clsx and tailwind-merge
  i18n.ts: Self-contained 4-language (zh/en/ja/ko) IMAGO editorial UI dictionary and language metadata
  cdn.ts: NEXT_PUBLIC_CDN_BASE_URL resolver mapping /assets/... cleanly between local public/assets and R2/S3 CDN
  db.ts: @neondatabase/serverless SQL client factory and withNeonRetry exponential-backoff wrapper for transient TLS/socket resets
  data-source.ts: Dual-mode Neon Postgres (60s TTL catalog cache + inflight dedupe + LQIP injection + live bilingual prompt queries with pre-migration fallback) / local data/works.json repository
protocol: 变更时更新此头部，然后检查 CLAUDE.md
