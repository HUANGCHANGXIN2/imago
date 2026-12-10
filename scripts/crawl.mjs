/**
 * [INPUT]: Fetches live HTML/JS chunks from https://www.alexselin.com/works/ and structured catalog JSON + media from https://media.alexselin.com/
 * [OUTPUT]: Writes data/site.json, data/works.json, data/design-spec.json, data/asset-manifest.json, and downloads verified assets to public/assets/{works,site,fonts}/
 * [POS]: Primary reproducible crawler, asset downloader, integrity validator, and design-spec emitter in scripts/
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const ASSETS_DIR = path.join(ROOT, "public", "assets");

const SITE_ORIGIN = "https://www.alexselin.com";
const WORKS_PAGE_URL = `${SITE_ORIGIN}/works/`;
const REMOTE_WORKS_JSON_URL = "https://media.alexselin.com/data/works.json";
const TAG_ORDER = ["film", "rain", "indoor", "wafu", "guofeng", "seaside", "daily", "fashion"];

const IMAGE_CONCURRENCY = 10;
const VIDEO_CONCURRENCY = 6;
const MAX_RETRIES = 5;
const IMAGE_TIMEOUT_MS = 25000;

const SITE_ASSETS = [
  {
    id: "site-mark",
    filename: "mark.svg",
    remoteUrl: `${SITE_ORIGIN}/brand/mark.svg`,
    mimeType: "image/svg+xml",
  },
  {
    id: "site-favicon",
    filename: "favicon.ico",
    remoteUrl: `${SITE_ORIGIN}/favicon.ico`,
    mimeType: "image/x-icon",
  },
  {
    id: "site-icon-32",
    filename: "icon-32.png",
    remoteUrl: `${SITE_ORIGIN}/brand/icon-32.png`,
    mimeType: "image/png",
  },
  {
    id: "site-icon-192",
    filename: "icon-192.png",
    remoteUrl: `${SITE_ORIGIN}/brand/icon-192.png`,
    mimeType: "image/png",
  },
  {
    id: "site-apple-touch-icon",
    filename: "apple-touch-icon.png",
    remoteUrl: `${SITE_ORIGIN}/brand/apple-touch-icon.png`,
    mimeType: "image/png",
  },
  {
    id: "site-og-card",
    filename: "og-card.jpg",
    remoteUrl: "https://media.alexselin.com/assets/og-card.jpg",
    mimeType: "image/jpeg",
  },
];

const FONT_ASSETS = [
  {
    id: "font-inter-latin",
    family: "Inter",
    style: "normal",
    weight: "100 900",
    filename: "inter-latin.woff2",
    remoteUrl: `${SITE_ORIGIN}/_next/static/media/07c7676b89ed2778-s.p.2bn3s6zvc0dyp.woff2`,
    mimeType: "font/woff2",
  },
  {
    id: "font-jetbrains-mono-latin",
    family: "JetBrains Mono",
    style: "normal",
    weight: "100 800",
    filename: "jetbrains-mono-latin.woff2",
    remoteUrl: `${SITE_ORIGIN}/_next/static/media/53897e768d329f66-s.p.3t6q91iet4nsy.woff2`,
    mimeType: "font/woff2",
  },
  {
    id: "font-cormorant-garamond-latin-400",
    family: "Cormorant Garamond",
    style: "normal",
    weight: "400",
    filename: "cormorant-garamond-latin-400.woff2",
    remoteUrl: `${SITE_ORIGIN}/_next/static/media/70df8053de025513-s.p.2fp922fonczfn.woff2`,
    mimeType: "font/woff2",
  },
  {
    id: "font-cormorant-garamond-latin-400-italic",
    family: "Cormorant Garamond",
    style: "italic",
    weight: "400",
    filename: "cormorant-garamond-latin-400-italic.woff2",
    remoteUrl: `${SITE_ORIGIN}/_next/static/media/f25dee53ed59e80e-s.p.2wff_81h8x61u.woff2`,
    mimeType: "font/woff2",
  },
];

function validateBuffer(buf, ext) {
  if (!buf || buf.length === 0) return { ok: false, reason: "empty buffer" };
  const headText = buf.subarray(0, 256).toString("utf8").trimStart().toLowerCase();
  if (headText.startsWith("<!doctype html") || headText.startsWith("<html")) {
    return { ok: false, reason: "HTML error page instead of asset" };
  }
  switch (ext.toLowerCase()) {
    case ".webp": {
      const riff = buf.subarray(0, 4).toString("ascii");
      const webp = buf.subarray(8, 12).toString("ascii");
      if (riff !== "RIFF" || webp !== "WEBP") {
        return { ok: false, reason: `invalid WEBP signature (${riff}/${webp})` };
      }
      return { ok: true };
    }
    case ".mp4": {
      const ftyp = buf.subarray(4, 8).toString("ascii");
      if (ftyp !== "ftyp") {
        return { ok: false, reason: `invalid MP4 ftyp header (${ftyp})` };
      }
      return { ok: true };
    }
    case ".png": {
      if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
        return { ok: false, reason: "invalid PNG header" };
      }
      return { ok: true };
    }
    case ".jpg":
    case ".jpeg": {
      if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) {
        return { ok: false, reason: "invalid JPEG header" };
      }
      return { ok: true };
    }
    case ".ico": {
      if (!(buf[0] === 0x00 && buf[1] === 0x00 && (buf[2] === 0x01 || buf[2] === 0x02) && buf[3] === 0x00)) {
        return { ok: false, reason: "invalid ICO header" };
      }
      return { ok: true };
    }
    case ".svg": {
      const svgText = buf.toString("utf8");
      if (!svgText.includes("<svg")) {
        return { ok: false, reason: "missing <svg tag" };
      }
      return { ok: true };
    }
    case ".woff2": {
      const sig = buf.subarray(0, 4).toString("ascii");
      if (sig !== "wOF2") {
        return { ok: false, reason: `invalid WOFF2 signature (${sig})` };
      }
      return { ok: true };
    }
    default:
      return { ok: true };
  }
}

async function fetchWithRetry(url, attempt = 1, timeoutMs = IMAGE_TIMEOUT_MS) {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return res;
  } catch (err) {
    if (attempt >= MAX_RETRIES) throw err;
    const delayMs = 500 * 2 ** (attempt - 1);
    console.warn(`  [retry ${attempt}/${MAX_RETRIES}] ${url}: ${err.message}`);
    await new Promise((r) => setTimeout(r, delayMs));
    return fetchWithRetry(url, attempt + 1, timeoutMs);
  }
}

async function downloadAndVerify(remoteUrl, localPath, timeoutMs = IMAGE_TIMEOUT_MS) {
  const ext = path.extname(localPath);
  try {
    const existing = await fs.readFile(localPath);
    const check = validateBuffer(existing, ext);
    if (check.ok) {
      return { bytes: existing.length, reused: true };
    }
  } catch {
    // file does not exist yet
  }

  await fs.mkdir(path.dirname(localPath), { recursive: true });
  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetchWithRetry(remoteUrl, 1, timeoutMs);
      const buf = Buffer.from(await res.arrayBuffer());
      const check = validateBuffer(buf, ext);
      if (!check.ok) {
        throw new Error(`Validation failed (${check.reason}) for ${remoteUrl}`);
      }
      const tmpPath = `${localPath}.tmp`;
      await fs.writeFile(tmpPath, buf);
      await fs.rename(tmpPath, localPath);
      return { bytes: buf.length, reused: false };
    } catch (err) {
      lastErr = err;
      console.warn(`  [dl retry ${attempt}/${MAX_RETRIES}] ${path.basename(localPath)}: ${err.message}`);
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 600 * 2 ** (attempt - 1)));
      }
    }
  }
  throw lastErr;
}

async function downloadVideoWithCurl(remoteUrl, localPath) {
  const ext = path.extname(localPath);
  try {
    const stat = await fs.stat(localPath);
    if (stat.size > 0) {
      const fh = await fs.open(localPath, "r");
      const head = Buffer.alloc(64);
      await fh.read(head, 0, 64, 0);
      await fh.close();
      if (validateBuffer(head, ext).ok) {
        return { bytes: stat.size, reused: true };
      }
    }
  } catch {
    // file does not exist yet
  }

  await fs.mkdir(path.dirname(localPath), { recursive: true });
  const tmpPath = `${localPath}.tmp`;
  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await execFileAsync(
        "curl",
        [
          "-sSfL",
          "--connect-timeout",
          "20",
          "--speed-time",
          "30",
          "--speed-limit",
          "1024",
          "-C",
          "-",
          "-o",
          tmpPath,
          remoteUrl,
        ],
        { maxBuffer: 1024 * 1024 },
      );
      const stat = await fs.stat(tmpPath);
      const fh = await fs.open(tmpPath, "r");
      const head = Buffer.alloc(64);
      await fh.read(head, 0, 64, 0);
      await fh.close();
      const check = validateBuffer(head, ext);
      if (stat.size === 0 || !check.ok) {
        await fs.rm(tmpPath, { force: true });
        throw new Error(`Validation failed (${check.reason || "0 bytes"}) for ${remoteUrl}`);
      }
      await fs.rename(tmpPath, localPath);
      return { bytes: stat.size, reused: false };
    } catch (err) {
      lastErr = err;
      console.warn(`  [video retry ${attempt}/${MAX_RETRIES}] ${path.basename(localPath)}: ${err.message}`);
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
  }
  throw lastErr;
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function runner() {
    while (true) {
      const i = nextIndex++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => runner()));
  return results;
}

function extractBalancedObject(source, startIdx) {
  let i = startIdx;
  let depth = 0;
  let inStr = false;
  let quote = "";
  let esc = false;
  for (; i < source.length; i++) {
    const ch = source[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === quote) inStr = false;
    } else {
      if (ch === '"' || ch === "'") {
        inStr = true;
        quote = ch;
      } else if (ch === "{") {
        depth++;
      } else if (ch === "}") {
        depth--;
        if (depth === 0) {
          return source.slice(startIdx, i + 1);
        }
      }
    }
  }
  throw new Error("Unbalanced object literal");
}

async function extractLiveLocales(worksHtml) {
  const jsUrls = [
    ...new Set(
      [...worksHtml.matchAll(/(?:src|href)="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map((m) => m[1]),
    ),
  ];
  let bundleText = null;
  for (const rel of jsUrls) {
    const res = await fetchWithRetry(`${SITE_ORIGIN}${rel}`);
    const txt = await res.text();
    if (txt.includes("works_page_p") && txt.includes("cta_support")) {
      bundleText = txt;
      break;
    }
  }
  if (!bundleText) {
    throw new Error("Could not locate i18n JS bundle from live /works/ page");
  }
  const localeMarkers = {
    zh: 'nav_contact:"联系"',
    en: 'nav_contact:"Contact"',
    ja: 'nav_contact:"連絡"',
    ko: 'nav_contact:"연락"',
  };
  const locales = {};
  for (const [lang, needle] of Object.entries(localeMarkers)) {
    const pos = bundleText.indexOf(needle);
    if (pos === -1) throw new Error(`Locale ${lang} not found in live bundle`);
    const bracePos = bundleText.lastIndexOf("{", pos);
    const objSrc = extractBalancedObject(bundleText, bracePos);
    locales[lang] = vm.runInNewContext(`(${objSrc})`);
  }
  return locales;
}

function buildDesignSpec() {
  return {
    sourceUrl: WORKS_PAGE_URL,
    verifiedAt: new Date().toISOString(),
    defaultTheme: "dark",
    themes: {
      dark: {
        attribute: 'data-theme="dark"',
        className: "dark",
        colorScheme: "dark",
        tokens: {
          "--bg": "#0f0d0b",
          "--bg2": "#141210",
          "--fg": "#ece6dc",
          "--fg2": "#c9c1b5",
          "--mute": "#a39a8e",
          "--line": "#2a2622",
          "--line2": "#5a534b",
          "--acc": "#e07a5f",
          "--inv": "#ece6dc",
          "--invfg": "#1c1916",
          "--invacc": "#8a3b28",
        },
        backdropColor: "rgba(10, 9, 8, 0.9)",
        headerSolidBg: "color-mix(in srgb, var(--bg) 82%, transparent)",
      },
      paper: {
        attribute: 'data-theme="paper"',
        className: "paper",
        colorScheme: "light",
        tokens: {
          "--bg": "#f4f0e8",
          "--bg2": "#ece6da",
          "--fg": "#1c1916",
          "--fg2": "#3d3832",
          "--mute": "#665e54",
          "--line": "#d8d0c3",
          "--line2": "#a99f91",
          "--acc": "#a8432b",
          "--inv": "#1c1916",
          "--invfg": "#f4f0e8",
          "--invacc": "#e07a5f",
        },
        backdropColor: "rgba(10, 9, 8, 0.9)",
        headerSolidBg: "color-mix(in srgb, var(--bg) 82%, transparent)",
      },
    },
    hairline: {
      default: "1px",
      highDpiMedia: "(min-resolution: 2x)",
      highDpiValue: "0.5px",
    },
    typography: {
      families: {
        display: '"Cormorant Garamond", serif',
        serif: '"Noto Serif SC", "Noto Serif JP", "Noto Serif KR", serif',
        sans: '"Inter", "Noto Sans SC", "Noto Sans JP", "Noto Sans KR", sans-serif',
        mono: '"JetBrains Mono", "Noto Sans SC", "Noto Sans JP", "Noto Sans KR", monospace',
      },
      langScaleOverrides: {
        zh: { "--fs": 1, "--ls": 1 },
        en: { "--fs": 0.86, "--ls": 0.45, mobileFsBelow560: 0.74 },
        ja: { "--fs": 0.94, "--ls": 0.8 },
        ko: { "--fs": 0.94, "--ls": 0.8 },
      },
      styles: {
        brandName: {
          fontFamily: "display",
          fontSize: "28px",
          fontWeight: 400,
          letterSpacing: "0.04em",
        },
        pageHeading: {
          selector: ".sl-works__h",
          fontFamily: "serif",
          fontSize: "calc(clamp(44px, 6vw, 80px) * var(--fs))",
          computedDesktop1440: "80px",
          fontWeight: 400,
          lineHeight: 1.1,
        },
        pageSubtitle: {
          selector: ".sl-works__p",
          fontFamily: "serif",
          fontSize: "calc(15px * var(--fs))",
          lineHeight: "30px",
          color: "var(--fg2)",
        },
        backLink: {
          selector: ".sl-back",
          fontFamily: "mono",
          fontSize: "12px",
          letterSpacing: "0.06em",
          color: "var(--mute)",
        },
        monoLabel: {
          selector: ".sl-mono",
          fontFamily: "mono",
          fontSize: "11px",
          letterSpacing: "0.06em",
        },
        headerLink: {
          selector: ".sl-header__link",
          fontFamily: "mono",
          fontSize: "11px",
          letterSpacing: "0.12em",
          width: "64px",
        },
        filterChip: {
          selector: ".sl-chip",
          fontFamily: "sans",
          fontSize: "13px",
          letterSpacing: "0.06em",
          padding: "8px 16px",
          borderRadius: "999px",
        },
        lightboxTitle: {
          selector: ".sl-lb__titles h3",
          fontFamily: "serif",
          fontSize: "24px",
          fontWeight: 400,
          lineHeight: "34px",
          letterSpacing: "0.02em",
        },
        lightboxMeta: {
          selector: ".sl-lb__meta",
          fontFamily: "mono",
          fontSize: "11px",
          lineHeight: "18px",
          letterSpacing: "0.1em",
        },
        promptLabel: {
          selector: ".sl-prompt-label",
          fontFamily: "mono",
          fontSize: "10.5px",
          lineHeight: "16px",
          letterSpacing: "0.2em",
          color: "var(--acc)",
        },
        promptBody: {
          selector: ".sl-prompt",
          fontFamily: "mono",
          fontSize: "12px",
          lineHeight: "22px",
          color: "var(--fg2)",
        },
      },
    },
    layout: {
      containerMaxWidth: "1320px",
      containerPaddingX: { desktop: "40px", mobileBelow560: "20px" },
      header: {
        height: "72px",
        position: "sticky",
        top: 0,
        zIndex: 50,
        rightGap: { desktop: "22px", mobileBelow560: "14px" },
        brandMarkSize: { width: "30px", height: "34px", gap: "12px" },
        solidThresholdScrollY: 24,
        hideThresholdScrollY: 240,
        backToTopThresholdViewportRatio: 0.8,
        solidBackdropFilter: "blur(12px)",
      },
      mainWorks: {
        paddingTop: "56px",
        paddingBottom: "120px",
        headMaxWidth: "720px",
        headGap: "20px",
        headMarginBottom: "48px",
        chipsGap: "10px",
        chipsMarginBottom: "40px",
      },
      grid: {
        selector: ".sl-wgrid",
        desktop: { columns: 4, rowGap: "24px", colGap: "20px", cardWidthAt1440: "295px" },
        tablet1100: { maxWidth: "1100px", columns: 3 },
        tablet900: { maxWidth: "900px", columns: 2 },
        mobile560: { maxWidth: "560px", columns: 2, rowGap: "14px", colGap: "10px" },
        cardAspectRatio: "3 / 4",
        cardBadgesPosition: { top: "10px", right: "10px", gap: "8px", promptDotSize: "6px", promptDotColor: "#e07a5f" },
      },
      lightbox: {
        selector: "dialog.sl-dialog.sl-modal",
        width: "min(1280px, 100% - 32px)",
        maxHeight: "94dvh",
        desktopHeight: "min(88dvh, 920px)",
        stagePadding: { desktop: "24px", mobileBelow900: "12px" },
        stageMaxHeightMobile: "58vh",
        sidebarWidth: "340px",
        sidebarPadding: { desktop: "32px 28px 28px", mobileBelow900: "24px 20px" },
        sidebarGap: "26px",
        thumbsColumns: { desktop: 4, mobileBelow900: 6 },
        thumbsGap: "6px",
        thumbsAspectRatio: "3 / 4",
        closeButtonSize: "40px",
        responsiveStackBreakpoint: "900px",
      },
      footer: {
        paddingY: "28px",
        borderTop: "var(--hair) solid var(--line)",
        socialIconSize: "32px",
        linksGap: "24px",
      },
    },
    controls: {
      langButton: { width: "58px", height: "30px", borderRadius: "999px", menuMinWidth: "132px" },
      themeSwitch: { width: "52px", height: "28px", knobSize: "22px", borderRadius: "999px" },
      contactMenu: { panelPadding: "10px", topOffset: "calc(100% + 14px)", rightOffset: "-12px" },
      actionButton: { width: "176px", height: "48px", hoverFill: "clip-path inset bottom-to-top + rolling text (.sl-roll)" },
    },
    transitionsAndMotion: {
      themeColors: "background-color .4s, color .4s, border-color .4s",
      headerSlide: "transform .5s cubic-bezier(.6, 0, .2, 1)",
      cardHoverScale: "transform 1s cubic-bezier(.2, .6, .2, 1) -> scale(1.04)",
      cardHoverScrim: "background #0f0d0b00 -> #0f0d0b1f over .5s",
      scrollReveal: "opacity .8s ease, transform .9s cubic-bezier(.2, .6, .2, 1) from translateY(28px), stagger (index % 8) * 60ms",
      chipActiveFill: "scale(.2) -> scale(1) over .45s cubic-bezier(.2, .7, .2, 1)",
      lightboxImageSlide: "opacity .5s, transform .6s cubic-bezier(.2, .7, .2, 1) from +/-16px",
      closeButtonHover: "rotate(90deg) over .5s cubic-bezier(.2, .7, .2, 1)",
      reducedMotion: "Disables transitions/animations and forces .sl-reveal visible",
    },
    interactions: {
      filterLogic:
        "Hash-synced filter (#prompt, #video, #tag=<tag>, empty=all). Non-video filters (all, prompt, tags) show works where isVideo === false; #video shows works where isVideo === true.",
      cardClick: "Opens native <dialog> lightbox (.sl-dialog.sl-modal) and restores focus on close; backdrop click and Esc close dialog.",
      lightboxNavigation: "Left/right 50% hover zones, thumbnail strip click, keyboard ArrowLeft/ArrowRight, touch horizontal swipe (>40px), plus preloading adjacent full images.",
      copyPrompt: "Copies raw prompt string to clipboard and toggles button label to copied state.",
      copyEmail: "Copies me@alexselin.com and displays fixed bottom toast (.sl-toast) for 1800ms.",
      mediaGuard: "Prevents contextmenu and dragstart on images/videos/.sl-work/.sl-guard matching live site.",
    },
  };
}

async function main() {
  console.log("[crawl] Starting crawl of", WORKS_PAGE_URL);
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(path.join(ASSETS_DIR, "site"), { recursive: true });
  await fs.mkdir(path.join(ASSETS_DIR, "fonts"), { recursive: true });
  await fs.mkdir(path.join(ASSETS_DIR, "works"), { recursive: true });

  // 1. Fetch live /works/ HTML & extract 4-language locales
  const worksHtmlRes = await fetchWithRetry(WORKS_PAGE_URL);
  const worksHtml = await worksHtmlRes.text();
  const locales = await extractLiveLocales(worksHtml);
  console.log("[crawl] Extracted locales:", Object.keys(locales).join(", "));

  // 2. Fetch live remote works.json
  const remoteWorksRes = await fetchWithRetry(REMOTE_WORKS_JSON_URL);
  const remoteData = await remoteWorksRes.json();
  if (!remoteData || !Array.isArray(remoteData.works)) {
    throw new Error("Invalid remote works.json payload");
  }
  console.log(`[crawl] Remote works.json loaded: ${remoteData.works.length} works (updated: ${remoteData.updated})`);

  // 3. Download site assets & fonts
  const manifestAssets = [];

  console.log("[crawl] Downloading site assets...");
  await runPool(SITE_ASSETS, 6, async (item) => {
    const localPath = path.join(ASSETS_DIR, "site", item.filename);
    const { bytes } = await downloadAndVerify(item.remoteUrl, localPath);
    manifestAssets.push({
      id: item.id,
      category: "site",
      workSlug: null,
      workTitle: null,
      folderName: "site",
      filename: item.filename,
      localPath,
      relativePath: `public/assets/site/${item.filename}`,
      publicUrl: `/assets/site/${item.filename}`,
      remoteUrl: item.remoteUrl,
      mimeType: item.mimeType,
      bytes,
    });
  });

  console.log("[crawl] Downloading self-hosted Latin fonts...");
  await runPool(FONT_ASSETS, 4, async (item) => {
    const localPath = path.join(ASSETS_DIR, "fonts", item.filename);
    const { bytes } = await downloadAndVerify(item.remoteUrl, localPath);
    manifestAssets.push({
      id: item.id,
      category: "font",
      workSlug: null,
      workTitle: null,
      folderName: "fonts",
      filename: item.filename,
      localPath,
      relativePath: `public/assets/fonts/${item.filename}`,
      publicUrl: `/assets/fonts/${item.filename}`,
      remoteUrl: item.remoteUrl,
      mimeType: item.mimeType,
      bytes,
    });
  });

  // 4. Plan all work media downloads (images + videos)
  const imageJobs = [];
  const videoJobs = [];
  const structuredWorks = [];

  for (const w of remoteData.works) {
    const paddedNo = String(w.no).padStart(3, "0");
    const slug = `work-${paddedNo}-${w.id}`;
    const cleanTitle = typeof w.title === "string" ? w.title.trim() : "";
    const displayTitle = cleanTitle || w.date || slug;
    const validTags = Array.isArray(w.tags) ? w.tags.filter((t) => TAG_ORDER.includes(t)) : [];
    const promptText = typeof w.prompt === "string" && w.prompt.trim() ? w.prompt : null;
    const isVideo = Boolean(w.video && w.video_src);

    let videoPublicUrl = null;
    if (isVideo && w.video_src) {
      const videoFilename = `00-${w.id}.mp4`;
      const videoLocalPath = path.join(ASSETS_DIR, "works", slug, videoFilename);
      videoPublicUrl = `/assets/works/${slug}/${videoFilename}`;
      videoJobs.push({
        id: `${slug}-video`,
        category: "video",
        workSlug: slug,
        workTitle: displayTitle,
        folderName: `works/${slug}`,
        filename: videoFilename,
        localPath: videoLocalPath,
        relativePath: `public/assets/works/${slug}/${videoFilename}`,
        publicUrl: videoPublicUrl,
        remoteUrl: w.video_src,
        mimeType: "video/mp4",
      });
    }

    const media = [];
    const totalImages = w.images.length;
    w.images.forEach((img, idx) => {
      const num = idx + 1;
      const paddedIdx = String(num).padStart(2, "0");
      const filename = `${paddedIdx}-${w.id}_${num}.webp`;
      const localPath = path.join(ASSETS_DIR, "works", slug, filename);
      const publicUrl = `/assets/works/${slug}/${filename}`;
      const width = Number(img.w) > 0 ? Number(img.w) : 900;
      const height = Number(img.h) > 0 ? Number(img.h) : 1200;

      imageJobs.push({
        id: `${slug}-img-${paddedIdx}`,
        category: "image",
        workSlug: slug,
        workTitle: displayTitle,
        folderName: `works/${slug}`,
        filename,
        localPath,
        relativePath: `public/assets/works/${slug}/${filename}`,
        publicUrl,
        remoteUrl: img.full,
        mimeType: "image/webp",
      });

      media.push({
        index: num,
        mediaType: "image",
        localPath: publicUrl,
        thumbPath: publicUrl,
        remoteUrl: img.full,
        remoteThumbUrl: img.thumb,
        width,
        height,
        alt: totalImages > 1 ? `${displayTitle} (${num}/${totalImages})` : displayTitle,
        caption: "",
      });
    });

    if (isVideo && videoPublicUrl) {
      const cover = media[0];
      media.push({
        index: media.length + 1,
        mediaType: "video",
        localPath: videoPublicUrl,
        thumbPath: cover ? cover.localPath : "",
        remoteUrl: w.video_src,
        width: cover ? cover.width : 1920,
        height: cover ? cover.height : 1080,
        alt: `${displayTitle} (Video)`,
        caption: "",
      });
    }

    const cover = media[0];
    structuredWorks.push({
      id: w.id,
      slug,
      no: w.no,
      date: w.date || "",
      title: cleanTitle,
      displayTitle,
      tags: validTags,
      hasPrompt: Boolean(promptText),
      prompt: promptText,
      isVideo,
      videoUrl: videoPublicUrl,
      remoteVideoUrl: w.video_src || null,
      detailUrl: w.url,
      coverImage: cover ? cover.localPath : "",
      coverWidth: cover ? cover.width : 900,
      coverHeight: cover ? cover.height : 1200,
      imageCount: totalImages,
      media,
    });
  }

  console.log(`[crawl] Downloading ${imageJobs.length} work images (concurrency=${IMAGE_CONCURRENCY})...`);
  let doneImgs = 0;
  let reusedImgs = 0;
  const imgManifestEntries = await runPool(imageJobs, IMAGE_CONCURRENCY, async (job) => {
    const { bytes, reused } = await downloadAndVerify(job.remoteUrl, job.localPath, IMAGE_TIMEOUT_MS);
    doneImgs++;
    if (reused) reusedImgs++;
    if (doneImgs % 50 === 0 || doneImgs === imageJobs.length) {
      console.log(`  [images] ${doneImgs}/${imageJobs.length} (reused: ${reusedImgs})`);
    }
    return { ...job, bytes };
  });

  console.log(`[crawl] Downloading ${videoJobs.length} work videos (concurrency=${VIDEO_CONCURRENCY})...`);
  let doneVids = 0;
  let reusedVids = 0;
  const vidManifestEntries = await runPool(videoJobs, VIDEO_CONCURRENCY, async (job) => {
    const { bytes, reused } = await downloadVideoWithCurl(job.remoteUrl, job.localPath);
    doneVids++;
    if (reused) reusedVids++;
    console.log(
      `  [videos] ${doneVids}/${videoJobs.length}: ${job.filename} (${(bytes / 1024 / 1024).toFixed(2)} MB${reused ? ", reused" : ""})`,
    );
    return { ...job, bytes };
  });

  const allManifestAssets = [...manifestAssets, ...imgManifestEntries, ...vidManifestEntries];
  const totalBytes = allManifestAssets.reduce((sum, a) => sum + a.bytes, 0);

  // 5. Write data/site.json
  const siteJson = {
    siteName: "Alex · Selin",
    brandName: "Selin",
    brandAriaLabel: "A · Selin",
    pageTitle: "全部作品｜Alex · Selin",
    description: "Selin 在 X 发布的全部写实人像作品。按风格筛选，查看整组大图，有提示词的可直接复制。",
    ogDescription: "Selin 的全部写实人像作品与提示词。",
    canonicalUrl: WORKS_PAGE_URL,
    defaultTheme: "dark",
    themes: ["dark", "paper"],
    defaultLang: "zh",
    supportedLangs: ["zh", "en", "ja", "ko"],
    langHtmlMap: { zh: "zh-CN", en: "en", ja: "ja", ko: "ko" },
    langShortLabels: { zh: "中", en: "EN", ja: "日", ko: "한" },
    langLabels: { zh: "中文", en: "English", ja: "日本語", ko: "한국어" },
    tagOrder: TAG_ORDER,
    social: {
      xUrl: "https://x.com/Alexvhyn",
      xHandle: "@Alexvhyn",
      email: "me@alexselin.com",
    },
    copyright: "© 2026 Alex · Selin",
    assets: {
      brandMark: "/assets/site/mark.svg",
      favicon: "/assets/site/favicon.ico",
      icon32: "/assets/site/icon-32.png",
      icon192: "/assets/site/icon-192.png",
      appleTouchIcon: "/assets/site/apple-touch-icon.png",
      ogImage: "/assets/site/og-card.jpg",
    },
    fonts: {
      selfHosted: FONT_ASSETS.map((f) => ({
        family: f.family,
        style: f.style,
        weight: f.weight,
        publicUrl: `/assets/fonts/${f.filename}`,
      })),
      googleFontsCjk: [
        "Noto Serif SC:wght@400;600",
        "Noto Sans SC:wght@400;500",
        "Noto Serif JP:wght@400;600",
        "Noto Sans JP:wght@400;500",
        "Noto Serif KR:wght@400;600",
        "Noto Sans KR:wght@400;500",
      ],
    },
    locales,
  };
  await fs.writeFile(path.join(DATA_DIR, "site.json"), `${JSON.stringify(siteJson, null, 2)}\n`, "utf8");

  // 6. Write data/works.json
  const worksJson = {
    schema: remoteData.schema ?? 1,
    updated: remoteData.updated,
    crawledAt: new Date().toISOString(),
    sourceUrl: WORKS_PAGE_URL,
    remoteDataUrl: REMOTE_WORKS_JSON_URL,
    totalWorks: structuredWorks.length,
    counts: {
      photoSets: structuredWorks.filter((w) => !w.isVideo).length,
      videoSets: structuredWorks.filter((w) => w.isVideo).length,
      withPrompt: structuredWorks.filter((w) => w.hasPrompt).length,
      totalImages: imgManifestEntries.length,
      totalVideos: vidManifestEntries.length,
    },
    tagOrder: TAG_ORDER,
    works: structuredWorks,
  };
  await fs.writeFile(path.join(DATA_DIR, "works.json"), `${JSON.stringify(worksJson, null, 2)}\n`, "utf8");

  // 7. Write data/design-spec.json
  const designSpec = buildDesignSpec();
  await fs.writeFile(path.join(DATA_DIR, "design-spec.json"), `${JSON.stringify(designSpec, null, 2)}\n`, "utf8");

  // 8. Write data/asset-manifest.json
  const assetManifest = {
    generatedAt: new Date().toISOString(),
    totalFiles: allManifestAssets.length,
    totalBytes,
    totalMB: Number((totalBytes / 1024 / 1024).toFixed(2)),
    counts: {
      site: SITE_ASSETS.length,
      fonts: FONT_ASSETS.length,
      worksImages: imgManifestEntries.length,
      worksVideos: vidManifestEntries.length,
    },
    assets: allManifestAssets,
  };
  await fs.writeFile(
    path.join(DATA_DIR, "asset-manifest.json"),
    `${JSON.stringify(assetManifest, null, 2)}\n`,
    "utf8",
  );

  console.log("[crawl] COMPLETE!");
  console.log(
    JSON.stringify(
      {
        works: structuredWorks.length,
        photoSets: worksJson.counts.photoSets,
        videoSets: worksJson.counts.videoSets,
        withPrompt: worksJson.counts.withPrompt,
        totalFiles: assetManifest.totalFiles,
        totalMB: assetManifest.totalMB,
        counts: assetManifest.counts,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("[crawl] FATAL:", err);
  process.exit(1);
});
