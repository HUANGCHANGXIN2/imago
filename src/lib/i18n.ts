/**
 * [INPUT]: 依赖 src/types/portfolio.ts 的 LangCode 类型
 * [OUTPUT]: 导出 IMAGO 平台的四语种词典（zh/en/ja/ko）与语言元数据
 * [POS]: src/lib 的独立国际化层，提供图片/视频双分类与工作室界面文案
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LangCode } from '@/types/portfolio';

export const BRAND_NAME = 'IMAGO';
export const ORIGINAL_SITE_URL = 'https://www.alexselin.com';

export const SUPPORTED_LANGS: readonly LangCode[] = ['zh', 'en', 'ja', 'ko'];

export const LANG_HTML_MAP: Record<LangCode, string> = {
  zh: 'zh-CN',
  en: 'en',
  ja: 'ja',
  ko: 'ko',
};

export const LANG_SHORT_LABELS: Record<LangCode, string> = {
  zh: '中',
  en: 'EN',
  ja: '日',
  ko: '한',
};

export const LANG_LABELS: Record<LangCode, string> = {
  zh: '中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
};

export interface ImagoLocale {
  siteTitle: string;
  siteDescription: string;
  mastheadTitle: string;
  mastheadSubtitle: string;
  tabPhotos: string;
  tabVideos: string;
  sortLabel: string;
  sortLatest: string;
  sortArchive: string;
  sortPromptFirst: string;
  densityLabel: string;
  density3: string;
  density4: string;
  density5: string;
  themeToLight: string;
  themeToDark: string;
  langLabel: string;
  promptHeading: string;
  promptLangLabel: string;
  promptLangZh: string;
  promptLangEn: string;
  promptSourceOriginal: string;
  promptSourceInferred: string;
  promptChars: string;
  copyPrompt: string;
  copiedPrompt: string;
  noPrompt: string;
  copyLink: string;
  linkCopied: string;
  openOriginal: string;
  visitOriginalSite: string;
  zoomIn: string;
  zoomOut: string;
  actualSize: string;
  fitToPage: string;
  rotateImage: string;
  downloadImage: string;
  backToGallery: string;
  prevWork: string;
  nextWork: string;
  prevSlide: string;
  nextSlide: string;
  close: string;
  backToTop: string;
  footerNote: string;
  tags: Record<string, string>;
}

export const IMAGO_LOCALES: Record<LangCode, ImagoLocale> = {
  zh: {
    siteTitle: 'IMAGO｜光影创作与提示词平台',
    siteDescription: '极简黑白视觉创作与提示词平台，收录写实人像影像、动态视频与双语结构化提示词。',
    mastheadTitle: '光影创作与提示词平台',
    mastheadSubtitle: '结构化收录写实人像影像、动态视频与双语创作提示词，支持沉浸审图与一键复用。',
    tabPhotos: '图片',
    tabVideos: '视频',
    sortLabel: '排序',
    sortLatest: '最新优先',
    sortArchive: '编号顺序',
    sortPromptFirst: '原始提示词优先',
    densityLabel: '列数',
    density3: '3 列宽松',
    density4: '4 列标准',
    density5: '5 列紧凑',
    themeToLight: '切换至浅色模式',
    themeToDark: '切换至深色模式',
    langLabel: '语言',
    promptHeading: 'PROMPT',
    promptLangLabel: '提示词语言',
    promptLangZh: '中文',
    promptLangEn: 'EN',
    promptSourceOriginal: '原始提示词',
    promptSourceInferred: 'AI 反推',
    promptChars: '字符',
    copyPrompt: '复制提示词',
    copiedPrompt: '已复制提示词',
    noPrompt: '该组影像未附带公开提示词。',
    copyLink: '复制链接',
    linkCopied: '已复制作品链接',
    openOriginal: '查看原图',
    visitOriginalSite: '访问原网站',
    zoomIn: '放大',
    zoomOut: '缩小',
    actualSize: '原始尺寸',
    fitToPage: '适应页面',
    rotateImage: '旋转',
    downloadImage: '下载',
    backToGallery: '返回画廊',
    prevWork: '上一组',
    nextWork: '下一组',
    prevSlide: '上一张',
    nextSlide: '下一张',
    close: '关闭',
    backToTop: '返回顶部',
    footerNote: '© 2026 IMAGO · 光影创作与提示词平台',
    tags: {
      film: '胶片复古',
      rain: '雨天',
      indoor: '居家深夜',
      wafu: '和风',
      guofeng: '国风',
      seaside: '海边',
      daily: '日常街拍',
      fashion: '时装大片',
    },
  },
  en: {
    siteTitle: 'IMAGO | Visual Studio & Prompt Platform',
    siteDescription: 'Minimalist monochrome visual creation and prompt platform featuring editorial portrait sets, motion reels, and structured prompts.',
    mastheadTitle: 'Visual Studio & Prompt Platform',
    mastheadSubtitle: 'Curated index of editorial portrait sets, motion reels, and bilingual structured prompts.',
    tabPhotos: 'Photos',
    tabVideos: 'Videos',
    sortLabel: 'Sort',
    sortLatest: 'Latest First',
    sortArchive: 'Archive Order',
    sortPromptFirst: 'Original Prompts First',
    densityLabel: 'Grid',
    density3: '3 Cols Comfortable',
    density4: '4 Cols Standard',
    density5: '5 Cols Compact',
    themeToLight: 'Switch to light mode',
    themeToDark: 'Switch to dark mode',
    langLabel: 'Language',
    promptHeading: 'PROMPT',
    promptLangLabel: 'Prompt language',
    promptLangZh: '中文',
    promptLangEn: 'EN',
    promptSourceOriginal: 'Original',
    promptSourceInferred: 'AI Inferred',
    promptChars: 'chars',
    copyPrompt: 'Copy Prompt',
    copiedPrompt: 'Prompt copied',
    noPrompt: 'No public prompt attached to this set.',
    copyLink: 'Copy Link',
    linkCopied: 'Deep link copied',
    openOriginal: 'Open Original',
    visitOriginalSite: 'Visit Original Site',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    actualSize: 'Actual Size',
    fitToPage: 'Fit to Page',
    rotateImage: 'Rotate',
    downloadImage: 'Download',
    backToGallery: 'Back to Gallery',
    prevWork: 'Prev Set',
    nextWork: 'Next Set',
    prevSlide: 'Previous slide',
    nextSlide: 'Next slide',
    close: 'Close',
    backToTop: 'Back to top',
    footerNote: '© 2026 IMAGO · Visual Studio & Prompt Platform',
    tags: {
      film: 'Film & Retro',
      rain: 'Rainy Days',
      indoor: 'Late Night In',
      wafu: 'Japanese Mood',
      guofeng: 'Chinese Style',
      seaside: 'Seaside',
      daily: 'Everyday Street',
      fashion: 'Editorial',
    },
  },
  ja: {
    siteTitle: 'IMAGO｜光影クリエイション＆プロンプト',
    siteDescription: 'ミニマルなモノクローム視覚創作・プロンプトプラットフォーム。写実ポートレート、動画、構造化プロンプトを収録。',
    mastheadTitle: '光影クリエイション＆プロンプト',
    mastheadSubtitle: '写実ポートレート、モーション動画、バイリンガルプロンプトを収録したクリエイティブプラットフォーム。',
    tabPhotos: '写真',
    tabVideos: '動画',
    sortLabel: '並び替え',
    sortLatest: '新着順',
    sortArchive: '番号順',
    sortPromptFirst: 'オリジナル優先',
    densityLabel: '列数',
    density3: '3列 ゆったり',
    density4: '4列 標準',
    density5: '5列 コンパクト',
    themeToLight: 'ライトモードへ切替',
    themeToDark: 'ダークモードへ切替',
    langLabel: '言語',
    promptHeading: 'PROMPT',
    promptLangLabel: 'プロンプト言語',
    promptLangZh: '中文',
    promptLangEn: 'EN',
    promptSourceOriginal: 'オリジナル',
    promptSourceInferred: 'AI 逆推',
    promptChars: '文字',
    copyPrompt: 'プロンプトをコピー',
    copiedPrompt: 'コピーしました',
    noPrompt: 'このセットには公開プロンプトがありません。',
    copyLink: 'リンクをコピー',
    linkCopied: '作品リンクをコピーしました',
    openOriginal: '原寸を開く',
    visitOriginalSite: '公式サイトを開く',
    zoomIn: '拡大',
    zoomOut: '縮小',
    actualSize: '原寸表示',
    fitToPage: '画面に合わせる',
    rotateImage: '回転',
    downloadImage: 'ダウンロード',
    backToGallery: 'ギャラリーへ戻る',
    prevWork: '前の作品',
    nextWork: '次の作品',
    prevSlide: '前の画像',
    nextSlide: '次の画像',
    close: '閉じる',
    backToTop: 'トップへ戻る',
    footerNote: '© 2026 IMAGO · Visual Studio & Prompt Platform',
    tags: {
      film: 'フィルム・レトロ',
      rain: '雨の日',
      indoor: '深夜の部屋',
      wafu: '和風',
      guofeng: '中華風',
      seaside: '海辺',
      daily: '日常スナップ',
      fashion: 'エディトリアル',
    },
  },
  ko: {
    siteTitle: 'IMAGO｜비주얼 스튜디오 & 프롬프트',
    siteDescription: '미니멀 모노크롬 비주얼 크리에이션 및 구조화된 프롬프트 플랫폼.',
    mastheadTitle: '비주얼 스튜디오 & 프롬프트',
    mastheadSubtitle: '인물 화보 시리즈, 모션 비디오, 이중 언어 구조화 프롬프트를 한눈에 탐색하고 활용하세요.',
    tabPhotos: '사진',
    tabVideos: '비디오',
    sortLabel: '정렬',
    sortLatest: '최신순',
    sortArchive: '번호순',
    sortPromptFirst: '원본 프롬프트 우선',
    densityLabel: '열',
    density3: '3열 여유',
    density4: '4열 표준',
    density5: '5열 콤팩트',
    themeToLight: '라이트 모드로 전환',
    themeToDark: '다크 모드로 전환',
    langLabel: '언어',
    promptHeading: 'PROMPT',
    promptLangLabel: '프롬프트 언어',
    promptLangZh: '中文',
    promptLangEn: 'EN',
    promptSourceOriginal: '원본 프롬프트',
    promptSourceInferred: 'AI 역추출',
    promptChars: '자',
    copyPrompt: '프롬프트 복사',
    copiedPrompt: '프롬프트를 복사했어요',
    noPrompt: '이 세트에는 공개된 프롬프트가 없습니다.',
    copyLink: '링크 복사',
    linkCopied: '작품 링크를 복사했어요',
    openOriginal: '원본 열기',
    visitOriginalSite: '원본 사이트 방문',
    zoomIn: '확대',
    zoomOut: '축소',
    actualSize: '원본 크기',
    fitToPage: '화면에 맞추기',
    rotateImage: '회전',
    downloadImage: '다운로드',
    backToGallery: '갤러리로 돌아가기',
    prevWork: '이전 작품',
    nextWork: '다음 작품',
    prevSlide: '이전 사진',
    nextSlide: '다음 사진',
    close: '닫기',
    backToTop: '맨 위로',
    footerNote: '© 2026 IMAGO · Visual Studio & Prompt Platform',
    tags: {
      film: '필름·레트로',
      rain: '비 오는 날',
      indoor: '한밤의 방',
      wafu: '일본풍',
      guofeng: '중국풍',
      seaside: '바닷가',
      daily: '일상 스냅',
      fashion: '에디토리얼',
    },
  },
};

export function getLocale(lang: LangCode): ImagoLocale {
  return IMAGO_LOCALES[lang] ?? IMAGO_LOCALES.zh;
}
