module: src/lib/ai/
level: L2
parent: ../CLAUDE.md
members:
  models.ts: Image and video model catalog, aspect ratio dimensions, style presets, and runtime provider capability detection
  prompt-optimizer.ts: Multi-provider bilingual prompt optimizer (OpenAI-compatible, Gemini, Volcengine Ark, and structured sandbox fallback) persisting to prompt_revisions
  media-providers.ts: Pluggable image/video generation and async task polling adapters (fal.ai, Volcengine Ark, Gemini, OpenAI-compatible, and deterministic sandbox) with R2 asset persistence
  job-runner.ts: Non-blocking generation job submission, upstream async polling, and deterministic sandbox progress orchestration
protocol: 变更时更新此头部，然后检查 CLAUDE.md
