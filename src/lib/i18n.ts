/**
 * [INPUT]: 依赖 src/types/portfolio.ts 的 LangCode 类型
 * [OUTPUT]: 导出 FRAME 站点的四语种词典（zh/en/ja/ko）与语言元数据
 * [POS]: src/lib 的独立国际化层，提供图片/视频双分类与工作室界面文案
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LangCode } from '@/types/portfolio';

export const BRAND_NAME = 'FRAME';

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

export interface FrameLocale {
  siteTitle: string;
  siteDescription: string;
  mastheadTitle: string;
  mastheadSubtitle: string;
  searchPlaceholder: string;
  searchAriaLabel: string;
  clearSearch: string;
  tabPhotos: string;
  tabVideos: string;
  kpiPhotos: string;
  kpiVideos: string;
  kpiPrompts: string;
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
  promptChars: string;
  copyPrompt: string;
  copiedPrompt: string;
  noPrompt: string;
  copyLink: string;
  linkCopied: string;
  openOriginal: string;
  driveArchive: string;
  backToGallery: string;
  prevWork: string;
  nextWork: string;
  prevSlide: string;
  nextSlide: string;
  close: string;
  emptyState: string;
  resetSearch: string;
  backToTop: string;
  footerNote: string;
  tags: Record<string, string>;
}

export const FRAME_LOCALES: Record<LangCode, FrameLocale> = {
  zh: {
    siteTitle: 'FRAME｜光影与提示词档案',
    siteDescription: '极简黑白摄影画廊与结构化提示词档案，收录写实人像影像与动态视频。',
    mastheadTitle: '光影与提示词档案',
    mastheadSubtitle: '结构化收录写实人像影像、动态视频与创作提示词，支持即时检索与极速预览。',
    searchPlaceholder: '搜索标题、编号或日期...',
    searchAriaLabel: '搜索作品档案',
    clearSearch: '清除搜索',
    tabPhotos: '图片',
    tabVideos: '视频',
    kpiPhotos: '图片作品',
    kpiVideos: '视频作品',
    kpiPrompts: '含提示词',
    sortLabel: '排序',
    sortLatest: '最新优先',
    sortArchive: '编号顺序',
    sortPromptFirst: '含提示词优先',
    densityLabel: '列数',
    density3: '3 列宽松',
    density4: '4 列标准',
    density5: '5 列紧凑',
    themeToLight: '切换至浅色模式',
    themeToDark: '切换至深色模式',
    langLabel: '语言',
    promptHeading: 'PROMPT',
    promptChars: '字符',
    copyPrompt: '复制提示词',
    copiedPrompt: '已复制提示词',
    noPrompt: '该组影像未附带公开提示词。',
    copyLink: '复制链接',
    linkCopied: '已复制作品链接',
    openOriginal: '查看原图',
    driveArchive: '云端原档',
    backToGallery: '返回画廊',
    prevWork: '上一组',
    nextWork: '下一组',
    prevSlide: '上一张',
    nextSlide: '下一张',
    close: '关闭',
    emptyState: '当前搜索条件下暂无匹配作品。',
    resetSearch: '清除搜索',
    backToTop: '返回顶部',
    footerNote: '© 2026 FRAME · 光影与提示词档案',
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
    siteTitle: 'FRAME | Visual & Prompt Archive',
    siteDescription: 'Minimalist monochrome photography archive featuring editorial portrait sets, motion reels, and structured prompts.',
    mastheadTitle: 'Visual & Prompt Archive',
    mastheadSubtitle: 'Curated index of editorial portrait sets, motion reels, and structured prompts with instant search.',
    searchPlaceholder: 'Search title, number, or date...',
    searchAriaLabel: 'Search archive',
    clearSearch: 'Clear search',
    tabPhotos: 'Photos',
    tabVideos: 'Videos',
    kpiPhotos: 'Photos',
    kpiVideos: 'Videos',
    kpiPrompts: 'Prompts',
    sortLabel: 'Sort',
    sortLatest: 'Latest First',
    sortArchive: 'Archive Order',
    sortPromptFirst: 'Prompts First',
    densityLabel: 'Grid',
    density3: '3 Cols Comfortable',
    density4: '4 Cols Standard',
    density5: '5 Cols Compact',
    themeToLight: 'Switch to light mode',
    themeToDark: 'Switch to dark mode',
    langLabel: 'Language',
    promptHeading: 'PROMPT',
    promptChars: 'chars',
    copyPrompt: 'Copy Prompt',
    copiedPrompt: 'Prompt copied',
    noPrompt: 'No public prompt attached to this set.',
    copyLink: 'Copy Link',
    linkCopied: 'Deep link copied',
    openOriginal: 'Open Original',
    driveArchive: 'Drive Archive',
    backToGallery: 'Back to Gallery',
    prevWork: 'Prev Set',
    nextWork: 'Next Set',
    prevSlide: 'Previous slide',
    nextSlide: 'Next slide',
    close: 'Close',
    emptyState: 'No matching works for the current search.',
    resetSearch: 'Clear search',
    backToTop: 'Back to top',
    footerNote: '© 2026 FRAME · Visual & Prompt Archive',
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
    siteTitle: 'FRAME｜光影とプロンプトアーカイブ',
    siteDescription: 'ミニマルなモノクローム写真アーカイブ。写実ポートレート、動画、構造化プロンプトを収録。',
    mastheadTitle: '光影とプロンプトアーカイブ',
    mastheadSubtitle: '写実ポートレート、モーション動画、構造化プロンプトを瞬時に検索・閲覧。',
    searchPlaceholder: 'タイトル・番号・日付で検索...',
    searchAriaLabel: 'アーカイブを検索',
    clearSearch: '検索をクリア',
    tabPhotos: '写真',
    tabVideos: '動画',
    kpiPhotos: '写真',
    kpiVideos: '動画',
    kpiPrompts: 'プロンプト付',
    sortLabel: '並び替え',
    sortLatest: '新着順',
    sortArchive: '番号順',
    sortPromptFirst: 'プロンプト優先',
    densityLabel: '列数',
    density3: '3列 ゆったり',
    density4: '4列 標準',
    density5: '5列 コンパクト',
    themeToLight: 'ライトモードへ切替',
    themeToDark: 'ダークモードへ切替',
    langLabel: '言語',
    promptHeading: 'PROMPT',
    promptChars: '文字',
    copyPrompt: 'プロンプトをコピー',
    copiedPrompt: 'コピーしました',
    noPrompt: 'このセットには公開プロンプトがありません。',
    copyLink: 'リンクをコピー',
    linkCopied: '作品リンクをコピーしました',
    openOriginal: '原寸を開く',
    driveArchive: 'Drive アーカイブ',
    backToGallery: 'ギャラリーへ戻る',
    prevWork: '前の作品',
    nextWork: '次の作品',
    prevSlide: '前の画像',
    nextSlide: '次の画像',
    close: '閉じる',
    emptyState: '検索条件に一致する作品が見つかりませんでした。',
    resetSearch: '検索をクリア',
    backToTop: 'トップへ戻る',
    footerNote: '© 2026 FRAME · Visual & Prompt Archive',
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
    siteTitle: 'FRAME｜비주얼 & 프롬프트 아카이브',
    siteDescription: '미니멀 모노크롬 사진 갤러리 및 구조화된 프롬프트 아카이브.',
    mastheadTitle: '비주얼 & 프롬프트 아카이브',
    mastheadSubtitle: '인물 화보 시리즈, 모션 비디오, 구조화된 프롬프트를 한눈에 탐색하고 검색하세요.',
    searchPlaceholder: '제목, 번호, 날짜 검색...',
    searchAriaLabel: '아카이브 검색',
    clearSearch: '검색 지우기',
    tabPhotos: '사진',
    tabVideos: '비디오',
    kpiPhotos: '사진',
    kpiVideos: '비디오',
    kpiPrompts: '프롬프트 포함',
    sortLabel: '정렬',
    sortLatest: '최신순',
    sortArchive: '번호순',
    sortPromptFirst: '프롬프트 우선',
    densityLabel: '열',
    density3: '3열 여유',
    density4: '4열 표준',
    density5: '5열 콤팩트',
    themeToLight: '라이트 모드로 전환',
    themeToDark: '다크 모드로 전환',
    langLabel: '언어',
    promptHeading: 'PROMPT',
    promptChars: '자',
    copyPrompt: '프롬프트 복사',
    copiedPrompt: '프롬프트를 복사했어요',
    noPrompt: '이 세트에는 공개된 프롬프트가 없습니다.',
    copyLink: '링크 복사',
    linkCopied: '작품 링크를 복사했어요',
    openOriginal: '원본 열기',
    driveArchive: 'Drive 아카이브',
    backToGallery: '갤러리로 돌아가기',
    prevWork: '이전 작품',
    nextWork: '다음 작품',
    prevSlide: '이전 사진',
    nextSlide: '다음 사진',
    close: '닫기',
    emptyState: '검색 조건에 맞는 작품이 없습니다.',
    resetSearch: '검색 지우기',
    backToTop: '맨 위로',
    footerNote: '© 2026 FRAME · Visual & Prompt Archive',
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

export function getLocale(lang: LangCode): FrameLocale {
  return FRAME_LOCALES[lang] ?? FRAME_LOCALES.zh;
}
