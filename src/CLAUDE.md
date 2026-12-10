module: src/
level: L2
parent: /CLAUDE.md
members:
  main.tsx: Application bootstrap mounting App to #root with ordered fonts, reset, tokens, layout, and lightbox stylesheets
  App.tsx: Root orchestrator managing data loading, dark/paper theme, 4-language copy, filter rules, work grid, lightbox, and toast
  types/portfolio.ts: TypeScript contracts matching data/site.json, data/works.json, data/design-spec.json, and data/drive-manifest.json
  data/loader.ts: Local JSON loader and zero-hotlink /assets/ path normalizer
  hooks/usePortfolioState.ts: Theme, 4-language, hash filter (#prompt/#video/#tag=xxx), /works/:slug navigation, and scroll header hooks
  components/Icons.tsx: Crisp inline SVG icons for stack/play badges, moon/sun switch, chevrons, close, and X logo
  components/SiteHeader.tsx: Sticky top navigation bar with brand mark, language menu, theme capsule switch, and contact dropdown
  components/FilterBar.tsx: Hash-synced pill filter bar covering all, prompt, 8 ordered tags, and video
  components/WorkCard.tsx: 3:4 portrait card with LCP prioritization, lazy loading, hover scrim, media guard, and overlay badges
  components/WorkLightbox.tsx: Native modal <dialog> detail viewer with stage navigation, image preloading, 3:4 thumbnails, copyable prompt, and X CTA
  components/SiteFooter.tsx: Minimal footer displaying copyright, X link, email copy trigger, and back-to-top button
  styles/fonts.css: Self-hosted @font-face declarations for Inter, JetBrains Mono, and Cormorant Garamond WOFF2 files
  styles/reset.css: Modern CSS reset, visually-hidden utility, focus-visible ring, and reduced-motion rules
  styles/tokens.css: Exact dark and paper theme custom properties, hairline token, and per-language typography scale overrides
  styles/layout.css: Sticky header, contact dropdown, works hero, pill filter bar, 4/3/2-column grid, footer, back-to-top, and toast
  styles/lightbox.css: Native <dialog> modal, two-column stage/340px sidebar, prompt box, and mobile responsive rules
protocol: 变更时更新此头部，然后检查 CLAUDE.md
