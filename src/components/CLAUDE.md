module: src/components/
level: L2
parent: src/CLAUDE.md
members:
  frame-logo.tsx: Geometric minimalist inline SVG viewfinder mark for FRAME
  providers.tsx: Client root context combining MotionConfig (reducedMotion), TooltipProvider, system-aware frame-theme, frame-lang, and ToastFloating
  site-header.tsx: 56px sticky command header with FRAME logo, centered Cmd+K / `/` search bar, 4-language menu, and morphing Sun/Moon switch
  filter-toolbar.tsx: Sticky 2-tab Photos/Videos segmented control with Motion layoutId pill, desktop 3/4/5-col density switcher, and sort dropdown
  work-card.tsx: 3:4 monochrome card reporting DOMRect on click for FLIP modal expansion, hover zoom, metadata whisper, and circular video play indicator (videos only)
  prompt-panel.tsx: On-demand /api/works/[slug]/prompt fetcher with default-Chinese 中文/EN segmented toggle, Original vs AI Inferred monochrome badge, skeleton shimmer, character count, and spring Copy->Check button
  work-lightbox.tsx: Card-origin FLIP spring split-pane Radix Dialog modal with theme-adaptive media stage, directional carousel, filmstrip, MP4 player, live bilingual prompt for photos and videos, utility actions, and prev/next work controls
  gallery-shell.tsx: /works studio orchestrator uniting command header, minimalist Editorial Masthead, 2-tab toolbar, dynamic density grid, original-prompt-aware sorting, floating back-to-top, and FLIP lightbox
  work-detail-view.tsx: /works/[slug] standalone split-pane SSR detail layout with theme-adaptive media stage and live bilingual prompt for photos and videos matching the studio lightbox
  site-footer.tsx: Minimalist single-line monochrome footer with FRAME mark and back-to-top trigger
  ui/: Real shadcn/ui Zinc monochrome primitives (button, badge, dialog, dropdown-menu, input, skeleton, separator, tooltip, toast)
protocol: 变更时更新此头部，然后检查 CLAUDE.md
