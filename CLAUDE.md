project: alexselin-works - Local pixel-faithful replica of https://www.alexselin.com/works/
stack: Vite 6 + React 19 + TypeScript 5 + Native HTML5 Dialog + CSS Custom Properties
directory:
  src/: Frontend application source (5 subdirectories: components/, data/, hooks/, styles/, types/)
  data/: Scraped portfolio JSON payloads, design specification, asset manifests, and live reference screenshots
  public/: Static assets served at /assets/ (works media, site icons, local fonts)
  scripts/: Crawler and Google Drive upload automation scripts
config:
  package.json: Dependencies and npm scripts (dev, typecheck, build, preview)
  tsconfig.json: Strict TypeScript compiler configuration with @/* path alias
  vite.config.ts: Vite build config with localDataPlugin bridging data/*.json into dev, preview, and dist/data/
  index.html: HTML5 entry document with dark/paper anti-FOUC bootstrap script
