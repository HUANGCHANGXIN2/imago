/**
 * [INPUT]: 依赖 react、src/types/portfolio.ts、src/data/loader.ts 与 src/components/Icons.tsx
 * [OUTPUT]: 导出 SiteHeader 组件（品牌标志、语言下拉、胶囊主题切换、联系下拉菜单与邮箱复制）
 * [POS]: src/components 的粘性顶部导航栏，随滚动呈现毛玻璃背景与自动收起动画
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { useEffect, useRef, useState } from 'react';
import type { LangCode, LocaleStrings, SiteData, ThemeMode } from '@/types/portfolio';
import { resolveLocalAssetUrl } from '@/data/loader';
import { ChevronDownIcon, MoonIcon, SunIcon, XLogoIcon } from '@/components/Icons';

interface SiteHeaderProps {
  site: SiteData;
  lang: LangCode;
  theme: ThemeMode;
  locale: LocaleStrings;
  isSolid: boolean;
  isHidden: boolean;
  onSelectLang: (lang: LangCode) => void;
  onToggleTheme: () => void;
  onResetHome: () => void;
  onCopyEmail: () => void;
}

export function SiteHeader({
  site,
  lang,
  theme,
  locale,
  isSolid,
  isHidden,
  onSelectLang,
  onToggleTheme,
  onResetHome,
  onCopyEmail,
}: SiteHeaderProps) {
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const langWrapRef = useRef<HTMLDivElement>(null);
  const contactWrapRef = useRef<HTMLDivElement>(null);

  const supportedLangs: LangCode[] =
    site.supportedLangs && site.supportedLangs.length > 0
      ? site.supportedLangs
      : ['zh', 'en', 'ja', 'ko'];

  const langLabels = site.langLabels ?? {
    zh: '中文',
    en: 'English',
    ja: '日本語',
    ko: '한국어',
  };
  const langShortLabels = site.langShortLabels ?? {
    zh: '中',
    en: 'EN',
    ja: '日',
    ko: '한',
  };
  const brandMarkSrc = resolveLocalAssetUrl(site.assets?.brandMark);

  useEffect(() => {
    if (!langMenuOpen && !contactOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (langWrapRef.current && !langWrapRef.current.contains(target)) {
        setLangMenuOpen(false);
      }
      if (contactWrapRef.current && !contactWrapRef.current.contains(target)) {
        setContactOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLangMenuOpen(false);
        setContactOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [langMenuOpen, contactOpen]);

  const headerClass = [
    'sl-header',
    isSolid ? 'is-solid' : '',
    isHidden && !langMenuOpen && !contactOpen ? 'is-hidden' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <header className={headerClass}>
      <div className="sl-header-inner">
        <a
          href="/works/"
          className="sl-brand"
          aria-label={site.brandAriaLabel || site.brandName || 'A · Selin'}
          onClick={(e) => {
            e.preventDefault();
            onResetHome();
          }}
        >
          {brandMarkSrc && (
            <img
              src={brandMarkSrc}
              alt=""
              className="sl-brand-mark"
              width={30}
              height={34}
              decoding="sync"
            />
          )}
          <span className="sl-brand-name">{site.brandName || 'Selin'}</span>
        </a>

        <nav className="sl-header-actions" aria-label="Site controls">
          <div className="sl-lang-wrap" ref={langWrapRef}>
            <button
              type="button"
              className="sl-lang-trigger"
              aria-haspopup="listbox"
              aria-expanded={langMenuOpen}
              aria-label={`${locale.lang_label || 'Language'}: ${langLabels[lang]}`}
              onClick={() => {
                setContactOpen(false);
                setLangMenuOpen((open) => !open);
              }}
            >
              <span>{langShortLabels[lang]}</span>
              <ChevronDownIcon className="sl-lang-chevron" />
            </button>
            {langMenuOpen && (
              <ul className="sl-lang-menu" role="listbox" aria-label={locale.lang_label || 'Language'}>
                {supportedLangs.map((code) => (
                  <li key={code} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={lang === code}
                      className={`sl-lang-option${lang === code ? ' is-active' : ''}`}
                      onClick={() => {
                        onSelectLang(code);
                        setLangMenuOpen(false);
                      }}
                    >
                      <span>{langLabels[code]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            className="sl-theme-toggle"
            role="switch"
            aria-checked={theme === 'paper'}
            aria-label={theme === 'dark' ? locale.theme_dark : locale.theme_light}
            onClick={onToggleTheme}
          >
            <span className="sl-theme-knob" aria-hidden="true">
              {theme === 'dark' ? (
                <MoonIcon className="sl-theme-icon" />
              ) : (
                <SunIcon className="sl-theme-icon" />
              )}
            </span>
          </button>

          <div className="sl-contact-wrap" ref={contactWrapRef}>
            <button
              type="button"
              className="sl-header__link"
              aria-haspopup="menu"
              aria-expanded={contactOpen}
              onClick={() => {
                setLangMenuOpen(false);
                setContactOpen((open) => !open);
              }}
            >
              {locale.nav_contact}
            </button>
            {contactOpen && (
              <div className="sl-contact-menu" role="menu">
                {site.social?.xUrl && (
                  <a
                    href={site.social.xUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sl-contact-item"
                    role="menuitem"
                    onClick={() => setContactOpen(false)}
                  >
                    <XLogoIcon className="sl-contact-x" />
                    <span>{locale.x_follow}</span>
                  </a>
                )}
                {site.social?.email && (
                  <button
                    type="button"
                    className="sl-contact-item"
                    role="menuitem"
                    onClick={() => {
                      onCopyEmail();
                      setContactOpen(false);
                    }}
                  >
                    <span className="sl-contact-email-label">{locale.email_label}</span>
                    <span className="sl-contact-email-addr">{site.social.email}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
