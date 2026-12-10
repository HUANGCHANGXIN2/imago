/**
 * [INPUT]: 依赖 src/types/portfolio.ts 的 SiteData 与 LocaleStrings
 * [OUTPUT]: 导出 SiteFooter 页脚组件，展示版权、X 外链、邮箱复制与回到顶部入口
 * [POS]: src/components 的底部导航与信息栏
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LocaleStrings, SiteData } from '@/types/portfolio';
import { XLogoIcon } from '@/components/Icons';

interface SiteFooterProps {
  site: SiteData;
  locale: LocaleStrings;
  onCopyEmail: () => void;
}

export function SiteFooter({ site, locale, onCopyEmail }: SiteFooterProps) {
  const copyright = site.copyright || '© 2026 Alex · Selin';

  return (
    <footer className="sl-footer">
      <div className="sl-footer-inner">
        <p className="sl-footer-copy">{copyright}</p>

        <div className="sl-footer-links">
          {site.social?.xUrl && (
            <a
              href={site.social.xUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="sl-footer-link sl-footer-social"
              aria-label={locale.x_follow}
            >
              <XLogoIcon />
              <span>{site.social.xHandle || '@Alexvhyn'}</span>
            </a>
          )}
          {site.social?.email && (
            <button
              type="button"
              className="sl-footer-link"
              onClick={onCopyEmail}
            >
              {site.social.email}
            </button>
          )}
          <button
            type="button"
            className="sl-footer-link"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            {locale.top}
          </button>
        </div>
      </div>
    </footer>
  );
}
