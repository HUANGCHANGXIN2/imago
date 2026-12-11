/**
 * [INPUT]: 依赖 src/types/portfolio.ts 的 LangCode 与 src/types/studio.ts 的 PromptStylePreset
 * [OUTPUT]: 导出 STUDIO_LOCALES 与 getStudioLocale（IMAGO 工作台四语种词典，覆盖双模指挥台、提示词优化器、实时任务轨与我的作品）
 * [POS]: src/lib 的独立工作台国际化层，与 i18n.ts 按领域拆分避免单文件膨胀
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LangCode } from '@/types/portfolio';
import type { PromptStylePreset } from '@/types/studio';

export interface StudioLocale {
  modeImage: string;
  modeVideo: string;
  promptLabel: string;
  placeholderImage: string;
  placeholderVideo: string;
  optimizePrompt: string;
  optimizingPrompt: string;
  optimizeHeading: string;
  applyZh: string;
  applyEn: string;
  dismissDiff: string;
  addReference: string;
  firstFrame: string;
  lastFrame: string;
  swapFrames: string;
  uploadingRef: string;
  modelLabel: string;
  ratioLabel: string;
  countLabel: string;
  durationLabel: string;
  advancedLabel: string;
  resolutionLabel: string;
  seedLabel: string;
  seedPlaceholder: string;
  negativeLabel: string;
  negativePlaceholder: string;
  motionLabel: string;
  audioLabel: string;
  generateImage: string;
  generateVideo: string;
  submitting: string;
  clearDraft: string;
  sandboxBadge: string;
  liveBadge: string;
  sandboxHint: string;
  liveHint: string;
  dockPlaceholder: string;
  dockExpand: string;
  queueTitle: string;
  queueRunningCount: string;
  queueEmpty: string;
  statusQueued: string;
  statusRunningImage: string;
  statusRunningVideo: string;
  statusSucceeded: string;
  statusFailed: string;
  actionPreview: string;
  actionToVideo: string;
  actionReuse: string;
  actionDelete: string;
  actionRemix: string;
  actionAsFirstFrame: string;
  tabCreations: string;
  creationsEmptyTitle: string;
  creationsEmptyDesc: string;
  toastRemixed: string;
  toastFirstFrameSet: string;
  toastJobSubmitted: string;
  toastJobDeleted: string;
  toastOptimized: string;
  toastUploadDone: string;
  toastPromptRequired: string;
  presets: Record<PromptStylePreset, string>;
  cameraMotions: Record<'auto' | 'static' | 'push-in' | 'orbit' | 'pan', string>;
}

export const STUDIO_LOCALES: Record<LangCode, StudioLocale> = {
  zh: {
    modeImage: '图片',
    modeVideo: '视频',
    promptLabel: '创作提示词',
    placeholderImage:
      '描述你想生成的画面主体、光线氛围与构图细节…（支持粘贴参考图，⌘ + Enter 生成）',
    placeholderVideo:
      '描述动态画面、主体动作与镜头运动轨迹…（可上传或从画廊导入首尾帧，⌘ + Enter 生成）',
    optimizePrompt: '优化提示词',
    optimizingPrompt: '优化中…',
    optimizeHeading: '结构化优化建议',
    applyZh: '采用中文',
    applyEn: '采用 EN',
    dismissDiff: '收起',
    addReference: '参考图',
    firstFrame: '首帧',
    lastFrame: '尾帧',
    swapFrames: '互换首尾帧',
    uploadingRef: '上传中…',
    modelLabel: '模型',
    ratioLabel: '画幅',
    countLabel: '张数',
    durationLabel: '时长',
    advancedLabel: '高级参数',
    resolutionLabel: '清晰度',
    seedLabel: '随机种子',
    seedPlaceholder: '留空随机',
    negativeLabel: '反向排除词',
    negativePlaceholder: '如：过度磨皮、畸变、水印…',
    motionLabel: '运镜',
    audioLabel: '环境音效',
    generateImage: '生成图片',
    generateVideo: '生成视频',
    submitting: '提交中…',
    clearDraft: '清空',
    sandboxBadge: 'SANDBOX',
    liveBadge: 'LIVE',
    sandboxHint:
      '当前未配置模型 API Key，正运行于内置沙箱模式（可完整体验提示词优化与异步任务流；配置 FAL_KEY / GEMINI_API_KEY / VOLC_ARK_API_KEY / OPENAI_API_KEY 后自动切换真实生成）。',
    liveHint: '已检测到实时模型 API 密钥，生成结果将自动落盘至存储层。',
    dockPlaceholder: '描述光影画面，直接生成图片或视频…',
    dockExpand: '展开工作台',
    queueTitle: '实时任务轨',
    queueRunningCount: '进行中',
    queueEmpty: '暂无任务',
    statusQueued: '排队中',
    statusRunningImage: '显影中',
    statusRunningVideo: '渲染视频中',
    statusSucceeded: '已完成',
    statusFailed: '失败',
    actionPreview: '查看',
    actionToVideo: '转视频',
    actionReuse: '复用',
    actionDelete: '删除',
    actionRemix: '做同款',
    actionAsFirstFrame: '设为视频首帧',
    tabCreations: '我的作品',
    creationsEmptyTitle: '还没有生成记录',
    creationsEmptyDesc: '在上方工作台输入画面描述，或在灵感画廊任选一张点击「做同款」立即开始。',
    toastRemixed: '已载入工作台，可直接优化或生成',
    toastFirstFrameSet: '已设为视频首帧，可补充运镜后生成',
    toastJobSubmitted: '已加入实时任务轨，后台异步生成中',
    toastJobDeleted: '已删除生成记录',
    toastOptimized: '已生成双语结构化提示词建议',
    toastUploadDone: '参考图已上传',
    toastPromptRequired: '请先输入画面或动作描述',
    presets: {
      editorial: '写实人像',
      film: '胶片复古',
      cinematic: '电影质感',
      minimal: '极简工作室',
      motion: '动态运镜',
    },
    cameraMotions: {
      auto: '自动运镜',
      static: '固定机位',
      'push-in': '缓慢推进',
      orbit: '环绕镜头',
      pan: '横移摇镜',
    },
  },
  en: {
    modeImage: 'Image',
    modeVideo: 'Video',
    promptLabel: 'Creation prompt',
    placeholderImage:
      'Describe subject, lighting, lens, and mood… (paste reference image, ⌘ + Enter to generate)',
    placeholderVideo:
      'Describe motion, subject action, and camera trajectory… (attach first/last frame, ⌘ + Enter)',
    optimizePrompt: 'Optimize',
    optimizingPrompt: 'Refining…',
    optimizeHeading: 'Structured Prompt Suggestion',
    applyZh: 'Use 中文',
    applyEn: 'Use EN',
    dismissDiff: 'Dismiss',
    addReference: 'Reference',
    firstFrame: 'First Frame',
    lastFrame: 'Last Frame',
    swapFrames: 'Swap frames',
    uploadingRef: 'Uploading…',
    modelLabel: 'Model',
    ratioLabel: 'Ratio',
    countLabel: 'Count',
    durationLabel: 'Duration',
    advancedLabel: 'Advanced',
    resolutionLabel: 'Resolution',
    seedLabel: 'Seed',
    seedPlaceholder: 'Random',
    negativeLabel: 'Negative prompt',
    negativePlaceholder: 'e.g. plastic skin, artifacts, watermark…',
    motionLabel: 'Camera',
    audioLabel: 'Ambient audio',
    generateImage: 'Generate Image',
    generateVideo: 'Generate Video',
    submitting: 'Queuing…',
    clearDraft: 'Clear',
    sandboxBadge: 'SANDBOX',
    liveBadge: 'LIVE',
    sandboxHint:
      'Running in built-in sandbox mode (no model API key configured). Set FAL_KEY, GEMINI_API_KEY, VOLC_ARK_API_KEY, or OPENAI_API_KEY to enable live inference.',
    liveHint: 'Live AI provider configured. Outputs persist automatically to storage.',
    dockPlaceholder: 'Describe a scene to generate an image or video…',
    dockExpand: 'Open Studio',
    queueTitle: 'Active Queue',
    queueRunningCount: 'running',
    queueEmpty: 'No jobs yet',
    statusQueued: 'Queued',
    statusRunningImage: 'Developing',
    statusRunningVideo: 'Rendering video',
    statusSucceeded: 'Ready',
    statusFailed: 'Failed',
    actionPreview: 'Inspect',
    actionToVideo: 'To Video',
    actionReuse: 'Reuse',
    actionDelete: 'Delete',
    actionRemix: 'Remix',
    actionAsFirstFrame: 'Use as Video First Frame',
    tabCreations: 'My Creations',
    creationsEmptyTitle: 'No creations yet',
    creationsEmptyDesc:
      'Describe a visual above or click Remix on any curated gallery piece to start generating.',
    toastRemixed: 'Loaded into Studio Composer',
    toastFirstFrameSet: 'Set as Video First Frame',
    toastJobSubmitted: 'Job queued in Active Queue',
    toastJobDeleted: 'Creation removed',
    toastOptimized: 'Bilingual prompt suggestion ready',
    toastUploadDone: 'Reference image uploaded',
    toastPromptRequired: 'Please enter a prompt first',
    presets: {
      editorial: 'Editorial Portrait',
      film: '35mm Film',
      cinematic: 'Cinematic',
      minimal: 'Minimal Studio',
      motion: 'Cinema Motion',
    },
    cameraMotions: {
      auto: 'Auto',
      static: 'Static',
      'push-in': 'Slow Push-in',
      orbit: 'Orbit',
      pan: 'Smooth Pan',
    },
  },
  ja: {
    modeImage: '画像',
    modeVideo: '動画',
    promptLabel: '生成プロンプト',
    placeholderImage:
      '被写体・光影・構図を入力…（画像ペースト対応、⌘ + Enter で生成）',
    placeholderVideo:
      '動き・カメラワーク・雰囲気を入力…（最初/最後のフレーム指定可、⌘ + Enter）',
    optimizePrompt: '最適化',
    optimizingPrompt: '最適化中…',
    optimizeHeading: '構造化プロンプト提案',
    applyZh: '中文を適用',
    applyEn: 'ENを適用',
    dismissDiff: '閉じる',
    addReference: '参照画像',
    firstFrame: '開始フレーム',
    lastFrame: '終了フレーム',
    swapFrames: 'フレーム入替',
    uploadingRef: 'アップロード中…',
    modelLabel: 'モデル',
    ratioLabel: '比率',
    countLabel: '枚数',
    durationLabel: '長さ',
    advancedLabel: '詳細設定',
    resolutionLabel: '解像度',
    seedLabel: 'シード',
    seedPlaceholder: 'ランダム',
    negativeLabel: 'ネガティブ',
    negativePlaceholder: '除外したい要素…',
    motionLabel: 'カメラ',
    audioLabel: '環境音',
    generateImage: '画像を生成',
    generateVideo: '動画を生成',
    submitting: '送信中…',
    clearDraft: 'クリア',
    sandboxBadge: 'SANDBOX',
    liveBadge: 'LIVE',
    sandboxHint:
      'APIキー未設定のためサンドボックスモードで動作中です。環境変数を設定すると自動でライブ生成に切り替わります。',
    liveHint: 'ライブAIプロバイダー接続済み。生成結果は自動保存されます。',
    dockPlaceholder: 'イメージを入力して画像・動画を生成…',
    dockExpand: 'スタジオを開く',
    queueTitle: '生成キュー',
    queueRunningCount: '実行中',
    queueEmpty: 'タスクなし',
    statusQueued: '待機中',
    statusRunningImage: '現像中',
    statusRunningVideo: '動画生成中',
    statusSucceeded: '完了',
    statusFailed: '失敗',
    actionPreview: '表示',
    actionToVideo: '動画化',
    actionReuse: '再利用',
    actionDelete: '削除',
    actionRemix: 'リミックス',
    actionAsFirstFrame: '動画の開始フレームに設定',
    tabCreations: '生成履歴',
    creationsEmptyTitle: '生成履歴はまだありません',
    creationsEmptyDesc:
      '上のスタジオでプロンプトを入力するか、ギャラリー作品のリミックスから始めましょう。',
    toastRemixed: 'スタジオに読み込みました',
    toastFirstFrameSet: '動画の開始フレームに設定しました',
    toastJobSubmitted: '生成キューに追加しました',
    toastJobDeleted: '生成履歴を削除しました',
    toastOptimized: 'バイリンガル最適化案を生成しました',
    toastUploadDone: '参照画像をアップロードしました',
    toastPromptRequired: 'プロンプトを入力してください',
    presets: {
      editorial: 'ポートレート',
      film: '35mmフィルム',
      cinematic: 'シネマティック',
      minimal: 'ミニマル',
      motion: 'シネマモーション',
    },
    cameraMotions: {
      auto: '自動',
      static: '固定',
      'push-in': 'プッシュイン',
      orbit: 'オービット',
      pan: 'パン',
    },
  },
  ko: {
    modeImage: '이미지',
    modeVideo: '비디오',
    promptLabel: '생성 프롬프트',
    placeholderImage:
      '피사체, 조명, 구도를 입력하세요… (이미지 붙여넣기 지원, ⌘ + Enter 생성)',
    placeholderVideo:
      '움직임과 카메라 무빙을 입력하세요… (시작/끝 프레임 지정 가능, ⌘ + Enter)',
    optimizePrompt: '프롬프트 최적화',
    optimizingPrompt: '최적화 중…',
    optimizeHeading: '구조화 프롬프트 제안',
    applyZh: '中文 적용',
    applyEn: 'EN 적용',
    dismissDiff: '닫기',
    addReference: '참조 이미지',
    firstFrame: '시작 프레임',
    lastFrame: '끝 프레임',
    swapFrames: '프레임 교체',
    uploadingRef: '업로드 중…',
    modelLabel: '모델',
    ratioLabel: '비율',
    countLabel: '매수',
    durationLabel: '길이',
    advancedLabel: '고급 설정',
    resolutionLabel: '해상도',
    seedLabel: '시드',
    seedPlaceholder: '랜덤',
    negativeLabel: '제외 키워드',
    negativePlaceholder: '제외할 요소 입력…',
    motionLabel: '카메라',
    audioLabel: '배경음',
    generateImage: '이미지 생성',
    generateVideo: '비디오 생성',
    submitting: '요청 중…',
    clearDraft: '초기화',
    sandboxBadge: 'SANDBOX',
    liveBadge: 'LIVE',
    sandboxHint:
      'API 키가 설정되지 않아 샌드박스 모드로 실행 중입니다. 공급자 키를 설정하면 실제 생성으로 자동 전환됩니다.',
    liveHint: '실시간 AI 공급자가 연결되었습니다. 결과물은 자동 저장됩니다.',
    dockPlaceholder: '장면을 묘사해 이미지나 비디오를 바로 생성하세요…',
    dockExpand: '스튜디오 열기',
    queueTitle: '실시간 작업 대기열',
    queueRunningCount: '진행 중',
    queueEmpty: '작업 없음',
    statusQueued: '대기 중',
    statusRunningImage: '생성 중',
    statusRunningVideo: '비디오 렌더링',
    statusSucceeded: '완료',
    statusFailed: '실패',
    actionPreview: '보기',
    actionToVideo: '비디오로',
    actionReuse: '재사용',
    actionDelete: '삭제',
    actionRemix: '리믹스',
    actionAsFirstFrame: '비디오 시작 프레임으로 사용',
    tabCreations: '내 작품',
    creationsEmptyTitle: '아직 생성된 작품이 없습니다',
    creationsEmptyDesc:
      '상단 스튜디오에 프롬프트를 입력하거나 갤러리 작품에서 리믹스를 눌러 시작하세요.',
    toastRemixed: '스튜디오에 불러왔습니다',
    toastFirstFrameSet: '비디오 시작 프레임으로 설정했습니다',
    toastJobSubmitted: '작업이 대기열에 등록되었습니다',
    toastJobDeleted: '생성 기록을 삭제했습니다',
    toastOptimized: '이중 언어 최적화 제안이 준비되었습니다',
    toastUploadDone: '참조 이미지가 업로드되었습니다',
    toastPromptRequired: '프롬프트를 먼저 입력하세요',
    presets: {
      editorial: '에디토리얼 인물',
      film: '35mm 필름',
      cinematic: '시네마틱',
      minimal: '미니멀 스튜디오',
      motion: '시네마 모션',
    },
    cameraMotions: {
      auto: '자동',
      static: '고정',
      'push-in': '푸시인',
      orbit: '오빗',
      pan: '패닝',
    },
  },
};

export function getStudioLocale(lang: LangCode): StudioLocale {
  return STUDIO_LOCALES[lang] ?? STUDIO_LOCALES.zh;
}
