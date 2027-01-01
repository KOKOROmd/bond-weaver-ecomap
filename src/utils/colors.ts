import type {
  AccentColor,
  EcoNodeKind,
  GenogramEdgeStyle,
  GenogramGender,
  RelationCurveStyle,
  RelationDirection,
  RelationType,
  UiThemeMode,
} from '../types/ecomap';

export interface ColorTheme {
  label: string;
  // Dark mode classes
  bg: string;
  border: string;
  headerBg: string;
  badgeBg: string;
  badgeText: string;
  // Light / Paper mode classes
  lightBg: string;
  lightBorder: string;
  lightHeaderBg: string;
  lightBadgeBg: string;
  lightBadgeText: string;
  // Common colors
  hex: string;
  laneBg: string;
  laneBorder: string;
  lightLaneBg: string;
  lightLaneBorder: string;
}

export const ACCENT_COLORS: Record<AccentColor, ColorTheme> = {
  slate: {
    label: 'スレート',
    bg: 'bg-slate-900/95',
    border: 'border-slate-600/70',
    headerBg: 'bg-slate-800/90',
    badgeBg: 'bg-slate-700/70',
    badgeText: 'text-slate-200',
    lightBg: 'bg-white/95',
    lightBorder: 'border-slate-300',
    lightHeaderBg: 'bg-slate-100',
    lightBadgeBg: 'bg-slate-200/80',
    lightBadgeText: 'text-slate-700',
    hex: '#64748b',
    laneBg: 'rgba(100, 116, 139, 0.08)',
    laneBorder: 'rgba(100, 116, 139, 0.35)',
    lightLaneBg: 'rgba(100, 116, 139, 0.07)',
    lightLaneBorder: 'rgba(100, 116, 139, 0.42)',
  },
  indigo: {
    label: 'インディゴ',
    bg: 'bg-slate-900/95',
    border: 'border-indigo-500/60',
    headerBg: 'bg-indigo-950/85',
    badgeBg: 'bg-indigo-500/20',
    badgeText: 'text-indigo-200',
    lightBg: 'bg-white/95',
    lightBorder: 'border-indigo-300',
    lightHeaderBg: 'bg-indigo-50',
    lightBadgeBg: 'bg-indigo-100',
    lightBadgeText: 'text-indigo-700',
    hex: '#6366f1',
    laneBg: 'rgba(99, 102, 241, 0.08)',
    laneBorder: 'rgba(99, 102, 241, 0.38)',
    lightLaneBg: 'rgba(99, 102, 241, 0.06)',
    lightLaneBorder: 'rgba(99, 102, 241, 0.42)',
  },
  sky: {
    label: 'スカイ',
    bg: 'bg-slate-900/95',
    border: 'border-sky-500/60',
    headerBg: 'bg-sky-950/85',
    badgeBg: 'bg-sky-500/20',
    badgeText: 'text-sky-200',
    lightBg: 'bg-white/95',
    lightBorder: 'border-sky-300',
    lightHeaderBg: 'bg-sky-50',
    lightBadgeBg: 'bg-sky-100',
    lightBadgeText: 'text-sky-700',
    hex: '#0ea5e9',
    laneBg: 'rgba(14, 165, 233, 0.08)',
    laneBorder: 'rgba(14, 165, 233, 0.38)',
    lightLaneBg: 'rgba(14, 165, 233, 0.06)',
    lightLaneBorder: 'rgba(14, 165, 233, 0.42)',
  },
  emerald: {
    label: 'エメラルド',
    bg: 'bg-slate-900/95',
    border: 'border-emerald-500/60',
    headerBg: 'bg-emerald-950/85',
    badgeBg: 'bg-emerald-500/20',
    badgeText: 'text-emerald-200',
    lightBg: 'bg-white/95',
    lightBorder: 'border-emerald-300',
    lightHeaderBg: 'bg-emerald-50',
    lightBadgeBg: 'bg-emerald-100',
    lightBadgeText: 'text-emerald-700',
    hex: '#10b981',
    laneBg: 'rgba(16, 185, 129, 0.08)',
    laneBorder: 'rgba(16, 185, 129, 0.38)',
    lightLaneBg: 'rgba(16, 185, 129, 0.06)',
    lightLaneBorder: 'rgba(16, 185, 129, 0.42)',
  },
  amber: {
    label: 'アンバー',
    bg: 'bg-slate-900/95',
    border: 'border-amber-500/60',
    headerBg: 'bg-amber-950/85',
    badgeBg: 'bg-amber-500/20',
    badgeText: 'text-amber-200',
    lightBg: 'bg-white/95',
    lightBorder: 'border-amber-300',
    lightHeaderBg: 'bg-amber-50',
    lightBadgeBg: 'bg-amber-100',
    lightBadgeText: 'text-amber-800',
    hex: '#f59e0b',
    laneBg: 'rgba(245, 158, 11, 0.08)',
    laneBorder: 'rgba(245, 158, 11, 0.38)',
    lightLaneBg: 'rgba(245, 158, 11, 0.07)',
    lightLaneBorder: 'rgba(245, 158, 11, 0.45)',
  },
  rose: {
    label: 'ローズ',
    bg: 'bg-slate-900/95',
    border: 'border-rose-500/60',
    headerBg: 'bg-rose-950/85',
    badgeBg: 'bg-rose-500/20',
    badgeText: 'text-rose-200',
    lightBg: 'bg-white/95',
    lightBorder: 'border-rose-300',
    lightHeaderBg: 'bg-rose-50',
    lightBadgeBg: 'bg-rose-100',
    lightBadgeText: 'text-rose-700',
    hex: '#f43f5e',
    laneBg: 'rgba(244, 63, 94, 0.08)',
    laneBorder: 'rgba(244, 63, 94, 0.38)',
    lightLaneBg: 'rgba(244, 63, 94, 0.06)',
    lightLaneBorder: 'rgba(244, 63, 94, 0.42)',
  },
  violet: {
    label: 'バイオレット',
    bg: 'bg-slate-900/95',
    border: 'border-violet-500/60',
    headerBg: 'bg-violet-950/85',
    badgeBg: 'bg-violet-500/20',
    badgeText: 'text-violet-200',
    lightBg: 'bg-white/95',
    lightBorder: 'border-violet-300',
    lightHeaderBg: 'bg-violet-50',
    lightBadgeBg: 'bg-violet-100',
    lightBadgeText: 'text-violet-700',
    hex: '#8b5cf6',
    laneBg: 'rgba(139, 92, 246, 0.08)',
    laneBorder: 'rgba(139, 92, 246, 0.38)',
    lightLaneBg: 'rgba(139, 92, 246, 0.06)',
    lightLaneBorder: 'rgba(139, 92, 246, 0.42)',
  },
  teal: {
    label: 'ティール',
    bg: 'bg-slate-900/95',
    border: 'border-teal-500/60',
    headerBg: 'bg-teal-950/85',
    badgeBg: 'bg-teal-500/20',
    badgeText: 'text-teal-200',
    lightBg: 'bg-white/95',
    lightBorder: 'border-teal-300',
    lightHeaderBg: 'bg-teal-50',
    lightBadgeBg: 'bg-teal-100',
    lightBadgeText: 'text-teal-700',
    hex: '#14b8a6',
    laneBg: 'rgba(20, 184, 166, 0.08)',
    laneBorder: 'rgba(20, 184, 166, 0.38)',
    lightLaneBg: 'rgba(20, 184, 166, 0.06)',
    lightLaneBorder: 'rgba(20, 184, 166, 0.42)',
  },
};

export interface CanvasThemePalette {
  label: string;
  isLight: boolean;
  canvasBgHex: string;
  canvasBgClass: string;
  panelBgClass: string;
  panelBorderClass: string;
  modalBgClass: string;
  gridDotHex: string;
  defaultEdgeHex: string;
  selectedEdgeHex: string;
  edgeLabelBgHex: string;
  edgeLabelBorderHex: string;
  edgeLabelTextHex: string;
  minimapMask: string;
}

export const UI_THEMES: Record<UiThemeMode, CanvasThemePalette> = {
  light: {
    label: '通常（ライト）',
    isLight: true,
    canvasBgHex: '#f1f5f9',
    canvasBgClass: 'bg-slate-100',
    panelBgClass: 'bg-white/95 text-slate-800',
    panelBorderClass: 'border-slate-200',
    modalBgClass: 'bg-white text-slate-800 border-slate-200',
    gridDotHex: '#94a3b8',
    defaultEdgeHex: '#64748b',
    selectedEdgeHex: '#4f46e5',
    edgeLabelBgHex: '#ffffff',
    edgeLabelBorderHex: '#cbd5e1',
    edgeLabelTextHex: '#1e293b',
    minimapMask: 'rgba(226, 232, 240, 0.65)',
  },
  paper: {
    label: 'ペーパー（生成り）',
    isLight: true,
    canvasBgHex: '#f5f2e8',
    canvasBgClass: 'bg-[#f5f2e8]',
    panelBgClass: 'bg-[#faf7ef]/95 text-stone-800',
    panelBorderClass: 'border-[#ddd6c5]',
    modalBgClass: 'bg-[#faf7ef] text-stone-800 border-[#d6d0c0]',
    gridDotHex: '#b8b09c',
    defaultEdgeHex: '#57534e',
    selectedEdgeHex: '#4f46e5',
    edgeLabelBgHex: '#fffdf7',
    edgeLabelBorderHex: '#d6d0c0',
    edgeLabelTextHex: '#292524',
    minimapMask: 'rgba(231, 226, 212, 0.65)',
  },
  dark: {
    label: 'ダーク',
    isLight: false,
    canvasBgHex: '#020617',
    canvasBgClass: 'bg-slate-950',
    panelBgClass: 'bg-slate-900/95 text-slate-100',
    panelBorderClass: 'border-slate-800',
    modalBgClass: 'bg-slate-900 text-slate-100 border-slate-700',
    gridDotHex: '#334155',
    defaultEdgeHex: '#64748b',
    selectedEdgeHex: '#a5b4fc',
    edgeLabelBgHex: '#0f172a',
    edgeLabelBorderHex: '#334155',
    edgeLabelTextHex: '#f1f5f9',
    minimapMask: 'rgba(2, 6, 23, 0.72)',
  },
};

export const ECO_NODE_KIND_META: Record<
  EcoNodeKind,
  { label: string; shortLabel: string; defaultColor: AccentColor; description: string }
> = {
  character: {
    label: '人物 / キャラクター',
    shortLabel: '人物',
    defaultColor: 'indigo',
    description: '主人公・仲間・NPC・家族など、設定を持つ個人ノード',
  },
  organization: {
    label: '組織 / 陣営 / 団体',
    shortLabel: '組織',
    defaultColor: 'teal',
    description: '騎士団・学園・ギルド・企業・支援機関などの集団',
  },
  place: {
    label: '拠点 / 場所 / 環境',
    shortLabel: '場所',
    defaultColor: 'emerald',
    description: '物語の舞台や生活拠点、重要な場所・環境資源',
  },
  concept: {
    label: '出来事 / 事件 / 概念',
    shortLabel: '出来事',
    defaultColor: 'violet',
    description: '過去の事件・呪い・秘密・重要アイテムなど関係を生む要因',
  },
  note: {
    label: 'メモ / 注釈',
    shortLabel: 'メモ',
    defaultColor: 'slate',
    description: '伏線メモ、設定補足、GM・制作者用覚書',
  },
  group: {
    label: '陣営枠 / グループ枠',
    shortLabel: '枠',
    defaultColor: 'sky',
    description: '勢力・家族・地域ごとにノードを囲んで整理する背景枠',
  },
};

export interface RelationTypeMeta {
  label: string;
  shortLabel: string;
  defaultColor: AccentColor;
  defaultStrength: 1 | 2 | 3 | 4 | 5;
  defaultDashed: boolean;
  defaultZigzag: boolean;
  description: string;
}

export const RELATION_TYPE_META: Record<RelationType, RelationTypeMeta> = {
  strong: {
    label: '強い絆・深い信頼',
    shortLabel: '強い絆',
    defaultColor: 'emerald',
    defaultStrength: 4,
    defaultDashed: false,
    defaultZigzag: false,
    description: '相棒・親友・強い支援関係・運命共同体（太実線）',
  },
  trust: {
    label: '友好・協力・信頼',
    shortLabel: '友好',
    defaultColor: 'sky',
    defaultStrength: 3,
    defaultDashed: false,
    defaultZigzag: false,
    description: '仲間・同盟・良好な協力関係（実線）',
  },
  love: {
    label: '好意・恋愛・執着',
    shortLabel: '恋愛・好意',
    defaultColor: 'rose',
    defaultStrength: 4,
    defaultDashed: false,
    defaultZigzag: false,
    description: '恋人・片想い・強い思慕や執着（ローズ実線）',
  },
  family: {
    label: '血縁・家族・師弟',
    shortLabel: '血縁・師弟',
    defaultColor: 'amber',
    defaultStrength: 3,
    defaultDashed: false,
    defaultZigzag: false,
    description: '親子・兄弟・師匠と弟子・主従関係（アンバー実線）',
  },
  tension: {
    label: '緊張・対立・敵対',
    shortLabel: '対立・緊張',
    defaultColor: 'rose',
    defaultStrength: 3,
    defaultDashed: false,
    defaultZigzag: true,
    description: '敵対・ライバル・不信・ストレス関係（エコマップ標準ギザギザ線）',
  },
  weak: {
    label: '希薄・疎遠・秘密',
    shortLabel: '希薄・秘密',
    defaultColor: 'violet',
    defaultStrength: 2,
    defaultDashed: true,
    defaultZigzag: false,
    description: '疎遠・面識程度・裏の繋がり・一方的な監視（破線）',
  },
  neutral: {
    label: '通常・業務・知人',
    shortLabel: '通常',
    defaultColor: 'slate',
    defaultStrength: 2,
    defaultDashed: false,
    defaultZigzag: false,
    description: '同僚・顔見知り・通常の所属関係（スレート実線）',
  },
};

export const GENOGRAM_GENDER_META: Record<
  GenogramGender,
  { label: string; symbol: string }
> = {
  male: { label: '男性 (□)', symbol: '□' },
  female: { label: '女性 (○)', symbol: '○' },
  other: { label: 'その他 (◇)', symbol: '◇' },
  unknown: { label: '不明 (?)', symbol: '?' },
};

export const GENOGRAM_GENERATION_OPTIONS: { value: number; label: string; shortLabel: string }[] = [
  { value: -2, label: '祖父母世代 (-2)', shortLabel: '祖父母世代' },
  { value: -1, label: '親世代 (-1)', shortLabel: '親世代' },
  { value: 0, label: '本人世代 (0)', shortLabel: '本人世代' },
  { value: 1, label: '子世代 (+1)', shortLabel: '子世代' },
  { value: 2, label: '孫世代 (+2)', shortLabel: '孫世代' },
];

export interface GenogramEdgeStyleMeta {
  label: string;
  shortLabel: string;
  symbol: string;
  defaultLabel: string;
  defaultDirection: RelationDirection;
  defaultCurveStyle: RelationCurveStyle;
  defaultDashed: boolean;
  defaultColor: AccentColor;
}

export const GENOGRAM_EDGE_STYLE_META: Record<
  GenogramEdgeStyle,
  GenogramEdgeStyleMeta
> = {
  none: {
    label: '指定なし（通常）',
    shortLabel: '通常',
    symbol: '—',
    defaultLabel: '',
    defaultDirection: 'bidirectional',
    defaultCurveStyle: 'bezier',
    defaultDashed: false,
    defaultColor: 'sky',
  },
  marriage: {
    label: '婚姻（夫婦）',
    shortLabel: '婚姻',
    symbol: '═',
    defaultLabel: '婚姻',
    defaultDirection: 'undirected',
    defaultCurveStyle: 'straight',
    defaultDashed: false,
    defaultColor: 'amber',
  },
  cohabitation: {
    label: '事実婚・同棲',
    shortLabel: '事実婚',
    symbol: '┄',
    defaultLabel: '事実婚',
    defaultDirection: 'undirected',
    defaultCurveStyle: 'straight',
    defaultDashed: true,
    defaultColor: 'amber',
  },
  separation: {
    label: '別居 (/)',
    shortLabel: '別居',
    symbol: '/',
    defaultLabel: '別居',
    defaultDirection: 'undirected',
    defaultCurveStyle: 'straight',
    defaultDashed: false,
    defaultColor: 'slate',
  },
  divorce: {
    label: '離婚 (//)',
    shortLabel: '離婚',
    symbol: '//',
    defaultLabel: '離婚',
    defaultDirection: 'undirected',
    defaultCurveStyle: 'straight',
    defaultDashed: false,
    defaultColor: 'rose',
  },
  parent_child: {
    label: '親子（実子）',
    shortLabel: '親子',
    symbol: '└',
    defaultLabel: '親子',
    defaultDirection: 'unidirectional',
    defaultCurveStyle: 'smoothstep',
    defaultDashed: false,
    defaultColor: 'amber',
  },
  adoptive: {
    label: '養子縁組',
    shortLabel: '養子',
    symbol: '└┄',
    defaultLabel: '養子',
    defaultDirection: 'unidirectional',
    defaultCurveStyle: 'smoothstep',
    defaultDashed: true,
    defaultColor: 'amber',
  },
  close: {
    label: '極めて親密 (二重線)',
    shortLabel: '親密 ═',
    symbol: '═',
    defaultLabel: '親密',
    defaultDirection: 'undirected',
    defaultCurveStyle: 'straight',
    defaultDashed: false,
    defaultColor: 'emerald',
  },
  fused: {
    label: '癒着・過密 (三重線)',
    shortLabel: '癒着 ≡',
    symbol: '≡',
    defaultLabel: '癒着',
    defaultDirection: 'undirected',
    defaultCurveStyle: 'straight',
    defaultDashed: false,
    defaultColor: 'violet',
  },
  cutoff: {
    label: '断絶・絶縁 (||)',
    shortLabel: '断絶 ||',
    symbol: '||',
    defaultLabel: '断絶',
    defaultDirection: 'undirected',
    defaultCurveStyle: 'straight',
    defaultDashed: false,
    defaultColor: 'rose',
  },
};
