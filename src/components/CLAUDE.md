module: src/components/
level: L2
parent: src/CLAUDE.md
members:
  frame-logo.tsx: Geometric minimalist inline SVG viewfinder mark for FRAME
  providers.tsx: Client root context combining MotionConfig (reducedMotion), TooltipProvider, frame-theme, frame-lang, and ToastFloating
  site-header.tsx: 56px sticky command header with FRAME logo, centered Cmd+K / `/` search bar, 4-language menu, and morphing Sun/Moon switch
  filter-toolbar.tsx: Sticky 2-tab Photos/Videos segmented control with Motion layoutId pill, desktop 3/4/5-col density switcher, and sort dropdown
  work-card.tsx: 3:4 monochrome card reporting DOMRect on click for FLIP modal expansion, hover zoom, metadata whisper, prompt marker, and circular video play indicator
  prompt-panel.tsx: On-demand /api/works/[slug]/prompt fetcher with monochrome skeleton shimmer, character count, and spring Copy->Check button
  work-lightbox.tsx: Card-origin FLIP spring split-pane Radix Dialog modal with directional carousel, filmstrip, MP4 player, live prompt, utility actions, and prev/next work controls
  gallery-shell.tsx: /works studio orchestrator uniting command header, Editorial Masthead + KPI strip, 2-tab toolbar, dynamic density grid, floating back-to-top, and FLIP lightbox
  work-detail-view.tsx: /works/[slug] standalone split-pane SSR detail layout matching the studio lightbox
  site-footer.tsx: Minimalist single-line monochrome footer with FRAME mark and back-to-top trigger
  ui/: Real shadcn/ui Zinc monochrome primitives (button, badge, dialog, dropdown-menu, input, skeleton, separator, tooltip, toast)
protocol: 变更时更新此头部，然后检查 CLAUDE.md
