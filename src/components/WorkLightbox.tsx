/**
 * [INPUT]: 依赖 react、src/types/portfolio.ts、src/data/loader.ts 与 src/components/Icons.tsx
 * [OUTPUT]: 导出 WorkLightbox 原生 <dialog class="sl-dialog sl-modal"> 作品详情灯箱组件
 * [POS]: src/components 的全站作品详情容器，支持大图浏览/预加载、键盘与滑动切图、视频播放、缩略图条、提示词复制与 X 助力 CTA
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LocaleStrings, SiteData, WorkItem } from '@/types/portfolio';
import { resolveLocalAssetUrl } from '@/data/loader';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  XLogoIcon,
} from '@/components/Icons';

interface WorkLightboxProps {
  work: WorkItem | null;
  site: SiteData;
  locale: LocaleStrings;
  onClose: () => void;
  onSelectTag: (tag: string) => void;
}

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

export function WorkLightbox({
  work,
  site,
  locale,
  onClose,
  onSelectTag,
}: WorkLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchStartX = useRef<number | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [slideDir, setSlideDir] = useState<'none' | 'next' | 'prev'>('none');
  const [copied, setCopied] = useState(false);

  // For photo sets, keep all image slides; for video sets, play the video with cover poster
  const imageSlides = useMemo(
    () => (work ? work.media.filter((m) => m.mediaType !== 'video') : []),
    [work]
  );

  const totalSlides = work?.isVideo ? 1 : imageSlides.length;
  const activeSlide = !work?.isVideo ? imageSlides[slideIndex] ?? imageSlides[0] : undefined;

  useEffect(() => {
    setSlideIndex(0);
    setSlideDir('none');
    setCopied(false);
  }, [work?.id, work?.slug]);

  // Preload adjacent full-resolution images for instant switching
  useEffect(() => {
    if (!work || work.isVideo || imageSlides.length <= 1) return;
    const neighbors = [
      (slideIndex + 1) % imageSlides.length,
      (slideIndex - 1 + imageSlides.length) % imageSlides.length,
    ];
    for (const idx of neighbors) {
      const url = resolveLocalAssetUrl(imageSlides[idx]?.localPath);
      if (url) {
        const img = new Image();
        img.src = url;
      }
    }
  }, [work, imageSlides, slideIndex]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (work && !dialog.open) {
      dialog.showModal();
    } else if (!work && dialog.open) {
      dialog.close();
    }
  }, [work]);

  const goPrev = useCallback(() => {
    if (totalSlides <= 1) return;
    setSlideDir('prev');
    setSlideIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  const goNext = useCallback(() => {
    if (totalSlides <= 1) return;
    setSlideDir('next');
    setSlideIndex((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    // Fallback light-dismiss for browsers without native closedby="any" (Safari)
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!work || work.isVideo || totalSlides <= 1) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    dialog.addEventListener('keydown', onKeyDown);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
      dialog.removeEventListener('keydown', onKeyDown);
    };
  }, [work, totalSlides, goPrev, goNext, onClose]);

  const handleCopyPrompt = async () => {
    if (!work?.prompt) return;
    try {
      await navigator.clipboard.writeText(work.prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = work.prompt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const title = work ? work.displayTitle || work.title : '';
  const xHref = work?.detailUrl || site.social?.xUrl || 'https://x.com/Alexvhyn';
  const videoMedia = work?.media.find((m) => m.mediaType === 'video');
  const videoSrc = work?.isVideo
    ? resolveLocalAssetUrl(work.videoUrl || videoMedia?.localPath)
    : '';
  const posterSrc = work?.isVideo
    ? resolveLocalAssetUrl(work.coverImage || videoMedia?.thumbPath)
    : '';
  const stageImgSrc =
    !work?.isVideo && activeSlide
      ? resolveLocalAssetUrl(activeSlide.localPath || activeSlide.thumbPath)
      : '';

  return (
    <dialog
      ref={dialogRef}
      className="sl-dialog sl-modal"
      aria-labelledby={work ? 'sl-lb-title' : undefined}
      aria-label={!work ? locale.works_h : undefined}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {work && (
        <div
          className="sl-lb"
          onContextMenu={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest('.sl-prompt-body')) return;
            e.preventDefault();
          }}
        >
          <div
            className="sl-lb-stage sl-guard"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || work.isVideo || totalSlides <= 1) {
                return;
              }
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const delta = endX - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(delta) > 40) {
                if (delta > 0) goPrev();
                else goNext();
              }
            }}
          >
            {work.isVideo && videoSrc ? (
              <video
                key={videoSrc}
                className="sl-lb-video"
                src={videoSrc}
                poster={posterSrc || undefined}
                width={work.coverWidth || videoMedia?.width}
                height={work.coverHeight || videoMedia?.height}
                controls
                playsInline
                autoPlay
                loop
              />
            ) : (
              stageImgSrc && (
                <img
                  key={`${work.id}-${slideIndex}`}
                  className={`sl-lb-img sl-lb-img--${slideDir}`}
                  src={stageImgSrc}
                  alt={activeSlide?.alt || `${title} (${slideIndex + 1}/${totalSlides})`}
                  width={activeSlide?.width || work.coverWidth}
                  height={activeSlide?.height || work.coverHeight}
                  draggable={false}
                  decoding="sync"
                />
              )
            )}

            {!work.isVideo && totalSlides > 1 && (
              <>
                <button
                  type="button"
                  className="sl-lb-nav sl-lb-nav--prev"
                  aria-label={locale.prev}
                  onClick={goPrev}
                >
                  <span className="sl-lb-nav-pill" aria-hidden="true">
                    <ChevronLeftIcon />
                  </span>
                </button>
                <button
                  type="button"
                  className="sl-lb-nav sl-lb-nav--next"
                  aria-label={locale.next}
                  onClick={goNext}
                >
                  <span className="sl-lb-nav-pill" aria-hidden="true">
                    <ChevronRightIcon />
                  </span>
                </button>
              </>
            )}
          </div>

          <aside className="sl-lb-side">
            <div className="sl-lb-head">
              <div className="sl-lb__titles">
                <h1 id="sl-lb-title" className="sl-lb-title">
                  {title}
                </h1>
                <p className="sl-lb__meta" aria-live="polite">
                  {work.isVideo
                    ? locale.f_video
                    : `${padTwo(slideIndex + 1)} / ${padTwo(totalSlides)}`}
                </p>
              </div>
              <form method="dialog">
                <button
                  type="submit"
                  className="sl-lb-close"
                  aria-label={locale.close}
                  autoFocus
                >
                  <CloseIcon />
                </button>
              </form>
            </div>

            {work.tags && work.tags.length > 0 && (
              <div className="sl-lb-tags">
                {work.tags.map((tag) => (
                  <a
                    key={tag}
                    href={`#tag=${encodeURIComponent(tag)}`}
                    className="sl-lb-tag"
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectTag(tag);
                      dialogRef.current?.close();
                    }}
                  >
                    {locale.tags?.[tag]?.name ?? tag}
                  </a>
                ))}
              </div>
            )}

            {!work.isVideo && totalSlides > 1 && (
              <div className="sl-lb-thumbs" role="list" aria-label="Thumbnails">
                {imageSlides.map((item, idx) => {
                  const src = resolveLocalAssetUrl(item.thumbPath || item.localPath);
                  const isCurrent = idx === slideIndex;
                  return (
                    <button
                      key={`${work.id}-thumb-${idx}`}
                      type="button"
                      className={`sl-lb-thumb${isCurrent ? ' is-active' : ''}`}
                      aria-label={`${title} ${idx + 1} / ${totalSlides}`}
                      aria-pressed={isCurrent}
                      onClick={() => {
                        setSlideDir(idx > slideIndex ? 'next' : 'prev');
                        setSlideIndex(idx);
                      }}
                    >
                      {src && (
                        <img
                          src={src}
                          alt=""
                          draggable={false}
                          loading="lazy"
                          decoding="async"
                          width={item.width || 180}
                          height={item.height || 240}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <hr className="sl-lb-divider" />

            <div className="sl-lb-prompt-section">
              {work.hasPrompt && work.prompt ? (
                <div className="sl-prompt-box">
                  <div className="sl-prompt-head">
                    <span className="sl-prompt-label">PROMPT</span>
                    <button
                      type="button"
                      className={`sl-prompt-copy${copied ? ' is-copied' : ''}`}
                      onClick={handleCopyPrompt}
                    >
                      {copied ? locale.copied : locale.copy}
                    </button>
                  </div>
                  <pre className="sl-prompt" tabIndex={0}>
                    <code>{work.prompt}</code>
                  </pre>
                </div>
              ) : (
                <p className="sl-no-prompt">{locale.no_prompt}</p>
              )}
            </div>

            <div className="sl-lb-foot">
              <a
                href={xHref}
                target="_blank"
                rel="noopener noreferrer"
                className="sl-support-card"
              >
                <span className="sl-support-icon" aria-hidden="true">
                  <XLogoIcon />
                </span>
                <span className="sl-support-copy">
                  <span className="sl-support-title">{locale.cta_support}</span>
                  <span className="sl-support-sub">{locale.cta_sub}</span>
                </span>
              </a>

              <form method="dialog">
                <button type="submit" className="sl-lb-all-btn">
                  {locale.about_btn}
                </button>
              </form>
            </div>
          </aside>
        </div>
      )}
    </dialog>
  );
}
