/**
 * [INPUT]: 依赖 vite、@vitejs/plugin-react、node:fs、node:path 与项目根 data/ 目录
 * [OUTPUT]: 导出 Vite 构建配置与 localDataPlugin（在 dev/preview/build 中无缝提供 /data/*.json）
 * [POS]: 根构建配置，桥接 scraper/uploader 产出的 data/*.json 与前端静态构建产物
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const DATA_DIR = path.resolve(__dirname, 'data');

function createDataMiddleware() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const reqUrl = req.url?.split('?')[0] ?? '';
    if (!reqUrl.startsWith('/data/') || !reqUrl.endsWith('.json')) {
      next();
      return;
    }

    const fileName = path.basename(reqUrl);
    const targetPath = path.join(DATA_DIR, fileName);

    if (!fs.existsSync(targetPath)) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: `Not found: ${fileName}` }));
      return;
    }

    try {
      const content = fs.readFileSync(targetPath, 'utf-8');
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(content);
    } catch {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: `Failed to read ${fileName}` }));
    }
  };
}

function localDataPlugin(): Plugin {
  return {
    name: 'alexselin-local-data',
    configureServer(server) {
      server.middlewares.use(createDataMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(createDataMiddleware());
    },
    closeBundle() {
      if (!fs.existsSync(DATA_DIR)) return;
      const outDataDir = path.resolve(__dirname, 'dist', 'data');
      fs.mkdirSync(outDataDir, { recursive: true });
      for (const entry of fs.readdirSync(DATA_DIR)) {
        if (!entry.endsWith('.json')) continue;
        const srcPath = path.join(DATA_DIR, entry);
        if (fs.statSync(srcPath).isFile()) {
          fs.copyFileSync(srcPath, path.join(outDataDir, entry));
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), localDataPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
