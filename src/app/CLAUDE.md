module: src/app/
level: L2
parent: src/CLAUDE.md
members:
  globals.css: Tailwind CSS v4 entry, self-hosted WOFF2 @font-face rules, monochrome Zinc dark/light CSS tokens, shimmer animation, and scrollbar utilities
  icon.svg: Geometric minimalist viewfinder SVG favicon for FRAME
  layout.tsx: Root Server Layout injecting system-aware anti-FOUC frame-theme/frame-lang bootstrap, metadataBase, and AppProviders
  page.tsx: Root route permanently redirecting to /works
  works/page.tsx: Dynamic SSR gallery page querying works list metadata and rendering GalleryShell
  works/[slug]/page.tsx: Dynamic SSR work detail page with generateMetadata ({title}｜FRAME and CDN og:image) and WorkDetailView
  api/health/route.ts: GET /api/health probe returning dataSource (neon|local), cdnMode (cdn|local), and totalWorks
  api/works/route.ts: GET /api/works list endpoint supporting tag, hasPrompt, promptSource, isVideo, q, limit, offset with zero prompt leakage
  api/works/[slug]/route.ts: GET /api/works/[slug] single work metadata endpoint omitting prompt text
  api/works/[slug]/prompt/route.ts: GET /api/works/[slug]/prompt dedicated on-demand bilingual prompt endpoint (promptZh/promptEn/promptSource/prompt) with 404 guard
protocol: 变更时更新此头部，然后检查 CLAUDE.md
