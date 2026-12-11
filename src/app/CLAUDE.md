module: src/app/
level: L2
parent: src/CLAUDE.md
members:
  globals.css: Tailwind CSS v4 entry, self-hosted WOFF2 @font-face rules, monochrome Zinc dark/light CSS tokens, auto-sizing composer textarea, native monochrome progress bar, shimmer animation, and scrollbar utilities
  icon.svg: Geometric minimalist viewfinder SVG favicon for IMAGO
  layout.tsx: Root Server Layout injecting system-aware anti-FOUC imago-theme/imago-lang bootstrap, metadataBase, and AppProviders
  page.tsx: Root SSR IMAGO Workbench homepage injecting curated works, active generation jobs, and provider capabilities into GalleryShell
  works/page.tsx: Dynamic SSR compatibility route sharing unified GalleryShell with /
  works/[slug]/page.tsx: Dynamic SSR work detail page with generateMetadata ({title}｜IMAGO and CDN og:image) and WorkDetailView
  api/health/route.ts: GET /api/health probe returning dataSource (neon|local), cdnMode (cdn|local), and totalWorks
  api/works/route.ts: GET /api/works list endpoint supporting tag, hasPrompt, promptSource, isVideo, limit, offset with zero prompt leakage
  api/works/[slug]/route.ts: GET /api/works/[slug] single work metadata endpoint omitting prompt text
  api/works/[slug]/prompt/route.ts: GET /api/works/[slug]/prompt dedicated on-demand bilingual prompt endpoint (promptZh/promptEn/promptSource/prompt) with 404 guard
  api/prompts/optimize/route.ts: POST /api/prompts/optimize bilingual prompt refinement endpoint persisting to prompt_revisions
  api/generations/route.ts: GET/POST /api/generations async image/video job listing, capability reporting, and submission endpoint
  api/generations/[id]/route.ts: GET/DELETE /api/generations/[id] single job status synchronization and deletion endpoint
  api/uploads/reference/route.ts: POST /api/uploads/reference validated multipart image upload endpoint persisting to R2 or local assets
protocol: 变更时更新此头部，然后检查 CLAUDE.md
