module: src/components/
level: L2
parent: src/CLAUDE.md
members:
  imago-logo.tsx: Geometric minimalist inline SVG viewfinder mark for IMAGO
  providers.tsx: Client root context combining MotionConfig (reducedMotion), TooltipProvider, system-aware imago-theme, imago-lang, and ToastFloating
  site-header.tsx: 56px sticky flat frosted header with left IMAGO logo and right-aligned active queue pulse badge, 4-language menu, and morphing Sun/Moon switch
  filter-toolbar.tsx: Non-sticky 3-tab Photos/Videos/My Creations segmented control with Motion layoutId pill, desktop 3/4/5-col density switcher, and sort dropdown
  work-card.tsx: Natural-aspect waterfall card with Xiaohongshu-style micro-LQIP Gaussian blur-up preloading, hover Remix trigger, below-fold content-visibility deferral, DOMRect FLIP origin reporting, and video-only play badge
  work-media-stage.tsx: Shared full-bleed Xiaohongshu-style media stage with zero-flash mouse/touch drag-to-slide, zoom-in click handoff to OriginalImageViewer, decoded image cache, LQIP blur-up, compact hover-reveal arrows & borderless counter, fixed-size pagination dots, and video player
  original-image-viewer.tsx: Portal-mounted Xiaohongshu-style original image viewer with moderate Gaussian blur backdrop, zoom-out cursor, and floating bottom pill toolbar (slide nav, zoom -/%/+, 1:1 actual vs fit toggle, 90deg rotate, download)
  prompt-panel.tsx: On-demand /api/works/[slug]/prompt (or inline creation prompt) panel with in-flight dedupe, default-Chinese 中文/EN segmented toggle, Original vs AI Inferred monochrome badge, skeleton shimmer, character count, and spring Copy->Check button
  work-lightbox.tsx: Xiaohongshu-style card-origin FLIP split-pane Radix Dialog modal uniting WorkMediaStage, external backdrop close button, clean right content pane (title/tags/bilingual prompt/Remix & To-Video handoff/original site link), and prev/next work controls
  gallery-shell.tsx: Unified / & /works studio orchestrator uniting minimalist header, compact masthead, dual-mode OmniComposer, live ActiveQueueStrip, 3-tab toolbar, balanced waterfall masonry, MyCreationsGrid, floating back-to-top, and FLIP lightbox
  work-detail-view.tsx: /works/[slug] standalone split-pane SSR detail layout uniting WorkMediaStage and clean bilingual prompt pane matching the studio lightbox
  site-footer.tsx: Minimalist single-line monochrome footer with IMAGO mark and back-to-top trigger
  studio/: Dual-mode OmniComposer, inline PromptDiffCard, ActiveQueueStrip, and MyCreationsGrid workbench components
  ui/: Real shadcn/ui Zinc monochrome primitives (button, badge, dialog, dropdown-menu, input, skeleton, separator, tooltip, toast)
protocol: 变更时更新此头部，然后检查 CLAUDE.md
