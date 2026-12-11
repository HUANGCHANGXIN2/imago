/**
 * [INPUT]: 依赖 next 的 Metadata、src/app/globals.css、src/lib/i18n.ts 与 src/components/providers.tsx
 * [OUTPUT]: 导出根布局 RootLayout 与 IMAGO 默认站点 metadata（含跟随系统的防闪烁主题引导脚本）
 * [POS]: src/app 的根布局外壳，为全站路由注入极简黑白主题、字体与客户端上下文
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { IMAGO_LOCALES } from '@/lib/i18n';
import { AppProviders } from '@/components/providers';
import '@/app/globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  ),
  title: IMAGO_LOCALES.zh.siteTitle,
  description: IMAGO_LOCALES.zh.siteDescription,
  openGraph: {
    title: IMAGO_LOCALES.zh.siteTitle,
    description: IMAGO_LOCALES.zh.siteDescription,
    type: 'website',
  },
};

const ANTI_FOUC_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('imago-theme') || localStorage.getItem('frame-theme');
    var mql = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    var isDark = saved === 'dark' ? true : saved === 'light' ? false : Boolean(mql && mql.matches);
    document.documentElement.classList.toggle('dark', isDark);
    var lang = localStorage.getItem('imago-lang') || localStorage.getItem('frame-lang');
    var langMap = { zh: 'zh-CN', en: 'en', ja: 'ja', ko: 'ko' };
    if (lang && langMap[lang]) {
      document.documentElement.lang = langMap[lang];
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: ANTI_FOUC_SCRIPT }} />
      </head>
      <body className="bg-background text-foreground antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
