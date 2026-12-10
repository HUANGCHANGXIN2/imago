/**
 * [INPUT]: 依赖 next、next/navigation、src/lib/data-source.ts、src/lib/i18n.ts 与 src/components/work-detail-view.tsx
 * [OUTPUT]: 导出 /works/[slug] SSR 详情页与动态 generateMetadata（生成 {title}｜FRAME 与 CDN og:image）
 * [POS]: src/app/works/[slug] 的单作品直达路由，兼顾 SEO 爬虫与深度链接分享
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getWorkBySlug } from '@/lib/data-source';
import { BRAND_NAME, FRAME_LOCALES } from '@/lib/i18n';
import { WorkDetailView } from '@/components/work-detail-view';

export const dynamic = 'force-dynamic';

interface WorkDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: WorkDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const work = await getWorkBySlug(decodeURIComponent(slug));

  if (!work) {
    return {
      title: `Not Found｜${BRAND_NAME}`,
    };
  }

  const tagNames = work.tags
    .map((t) => FRAME_LOCALES.zh.tags[t] ?? t)
    .join(' · ');
  const description = [
    work.displayTitle,
    work.isVideo ? '动态视频' : `${work.imageCount} 张影像`,
    tagNames,
    work.hasPrompt ? '含结构化提示词' : '',
  ]
    .filter(Boolean)
    .join(' — ');

  return {
    title: `${work.displayTitle}｜${BRAND_NAME}`,
    description,
    openGraph: {
      title: `${work.displayTitle}｜${BRAND_NAME}`,
      description,
      images: work.coverUrl
        ? [
            {
              url: work.coverUrl,
              width: work.coverWidth || 900,
              height: work.coverHeight || 1200,
              alt: work.displayTitle,
            },
          ]
        : undefined,
      type: 'article',
    },
  };
}

export default async function WorkDetailPage({ params }: WorkDetailPageProps) {
  const { slug } = await params;
  const work = await getWorkBySlug(decodeURIComponent(slug));

  if (!work) {
    notFound();
  }

  return <WorkDetailView work={work} />;
}
