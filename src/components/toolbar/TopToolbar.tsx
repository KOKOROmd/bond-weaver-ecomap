import React, { useMemo, useState } from 'react';
import {
  PanelLeft,
  PanelRight,
  User,
  Building2,
  MapPin,
  Sparkles,
  StickyNote,
  Layers,
  Undo2,
  Redo2,
  Orbit,
  CircleDot,
  Columns3,
  GitFork,
  LayoutGrid,
  Link2,
  Eye,
  Minimize2,
  Maximize,
  Maximize2,
  Sun,
  Moon,
  BookOpen,
  Search,
  SlidersHorizontal,
  Download,
  ArrowLeft,
  X,
} from 'lucide-react';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import type {
  AccentColor,
  EcoNodeKind,
  RelationType,
  UiThemeMode,
} from '../../types/ecomap';
import { RELATION_TYPE_META, UI_THEMES } from '../../utils/colors';

interface TopToolbarProps {
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenCustomFields: () => void;
  onOpenExport: () => void;
}

const QUICK_NODE_BUTTONS: {
  kind: Exclude<EcoNodeKind, 'group'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accentDark: string;
  accentLight: string;
}[] = [
  { kind: 'character', label: '人物', icon: User, accentDark: 'text-indigo-300', accentLight: 'text-indigo-600' },
  { kind: 'organization', label: '組織', icon: Building2, accentDark: 'text-teal-300', accentLight: 'text-teal-600' },
  { kind: 'place', label: '場所', icon: MapPin, accentDark: 'text-emerald-300', accentLight: 'text-emerald-600' },
  { kind: 'concept', label: '出来事', icon: Sparkles, accentDark: 'text-violet-300', accentLight: 'text-violet-600' },
  { kind: 'note', label: 'メモ', icon: StickyNote, accentDark: 'text-slate-300', accentLight: 'text-slate-600' },
];

const GROUP_PRESETS = [
  { label: '同居世帯 / 別居家族 / 支援機関', items: '同居世帯, 別居家族, 医療・支援機関', color: 'amber' as AccentColor },
  { label: '味方 / 中立 / 敵対', items: '味方陣営, 中立勢力, 敵対陣営', color: 'indigo' as AccentColor },
  { label: '家族 / 学校・職場 / 地域', items: '家族・親族, 学校・職場, 地域・支援機関', color: 'emerald' as AccentColor },
  { label: '王宮 / 騎士団 / 教会 / 裏社会', items: '王宮, 騎士団, 教会, 裏社会', color: 'amber' as AccentColor },
];

const THEME_OPTIONS: {
  mode: UiThemeMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { mode: 'light', label: '通常', icon: Sun },
  { mode: 'paper', label: '紙', icon: BookOpen },
  { mode: 'dark', label: 'ダーク', icon: Moon },
];

export const TopToolbar: React.FC<TopToolbarProps> = ({
  onToggleLeft,
  onToggleRight,
  onOpenCustomFields,
  onOpenExport,
}) => {
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const setUiTheme = useEcoMapStore((s) => s.setUiTheme);
  const palette = UI_THEMES[uiTheme];
  const isLight = palette.isLight;

  const project = useEcoMapStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const boardHistory = useEcoMapStore((s) => s.boardHistory);
  const goBackBoard = useEcoMapStore((s) => s.goBackBoard);
  const addNodeWithNewEntity = useEcoMapStore((s) => s.addNodeWithNewEntity);
  const addGroupFrameBatch = useEcoMapStore((s) => s.addGroupFrameBatch);

  const connectMode = useEcoMapStore((s) => s.connectMode);
  const setConnectMode = useEcoMapStore((s) => s.setConnectMode);
  const focusHighlightEnabled = useEcoMapStore((s) => s.focusHighlightEnabled);
  const setFocusHighlightEnabled = useEcoMapStore(
    (s) => s.setFocusHighlightEnabled
  );
  const defaultRelationType = useEcoMapStore((s) => s.defaultRelationType);
  const setDefaultRelationType = useEcoMapStore((s) => s.setDefaultRelationType);

  const undo = useEcoMapStore((s) => s.undo);
  const redo = useEcoMapStore((s) => s.redo);
  const pastCount = useEcoMapStore((s) => s.past.length);
  const futureCount = useEcoMapStore((s) => s.future.length);
  const autoLayoutActiveBoard = useEcoMapStore((s) => s.autoLayoutActiveBoard);
  const resolveOverlapsActiveBoard = useEcoMapStore(
    (s) => s.resolveOverlapsActiveBoard
  );
  const requestFitView = useEcoMapStore((s) => s.requestFitView);
  const setAllNodesMinimized = useEcoMapStore((s) => s.setAllNodesMinimized);

  const searchQuery = useEcoMapStore((s) => s.searchQuery);
  const setSearchQuery = useEcoMapStore((s) => s.setSearchQuery);
  const filterAffiliation = useEcoMapStore((s) => s.filterAffiliation);
  const setFilterAffiliation = useEcoMapStore((s) => s.setFilterAffiliation);

  const [showGroupMenu, setShowGroupMenu] = useState(false);
  const [groupText, setGroupText] = useState('味方陣営, 中立勢力, 敵対陣営');
  const [groupOrientation, setGroupOrientation] = useState<'horizontal' | 'vertical'>('vertical');

  const cardNodes = useMemo(
    () => board.nodes.filter((n) => n.data.kind !== 'group'),
    [board.nodes]
  );
  const allMinimized =
    cardNodes.length > 0 && cardNodes.every((n) => Boolean(n.data.minimized));

  const affiliations = useMemo(() => {
    const set = new Set<string>();
    for (const e of project.entities) {
      if (e.affiliation.trim()) set.add(e.affiliation.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ja'));
  }, [project.entities]);

  const groupBoxClass = isLight
    ? 'border-slate-200 bg-slate-100/90'
    : 'border-slate-800 bg-slate-950/80';

  const toolBtnClass = isLight
    ? 'text-slate-700 hover:bg-white hover:text-slate-950 hover:shadow-xs'
    : 'text-slate-200 hover:bg-slate-800 hover:text-white';

  const btnBase = isLight
    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
    : 'border-slate-700/80 bg-slate-800/80 text-slate-200 hover:bg-slate-700';

  const layoutMode = board.layoutMode ?? 'free';
  const layoutActiveClass = isLight
    ? 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300/80'
    : 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/40';
  const layoutModeLabel =
    layoutMode === 'radial'
      ? '放射整列ルール'
      : layoutMode === 'circle'
      ? '円形配置ルール'
      : layoutMode === 'affiliation'
      ? '陣営別ルール'
      : layoutMode === 'genogram'
      ? '家系図（世代別）ルール'
      : '現在配置ベース';

  return (
    <header
      className={`relative z-20 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs select-none transition-colors ${palette.panelBorderClass} ${palette.panelBgClass}`}
    >
      {/* 左側（RouteWeaver 共通配置）：左パネル開閉 → 戻る → ノード追加 → 接続/切離 → Undo/Redo・整列・被り解消・最小化・全体表示 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleLeft}
          title="左パネルを開閉"
          className={`rounded-lg p-1.5 transition ${toolBtnClass}`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        {boardHistory.length > 0 && (
          <button
            type="button"
            onClick={goBackBoard}
            title="前のマップに戻る"
            className={`mr-0.5 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              isLight
                ? 'border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100'
                : 'border-violet-500/40 bg-violet-950/50 text-violet-200 hover:bg-violet-900/60'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            戻る
          </button>
        )}

        {/* ノード追加パレット */}
        <div className={`flex items-center gap-0.5 rounded-xl border p-1 ${groupBoxClass}`}>
          {QUICK_NODE_BUTTONS.map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.kind}
                type="button"
                onClick={() => addNodeWithNewEntity(btn.kind)}
                title={`${btn.label}を新規追加`}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition ${toolBtnClass}`}
              >
                <Icon className={`h-3.5 w-3.5 ${isLight ? btn.accentLight : btn.accentDark}`} />
                <span>{btn.label}</span>
              </button>
            );
          })}

          {/* 陣営・世帯枠メニュー */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowGroupMenu((v) => !v)}
              title="陣営・エリア・同居世帯枠を配置"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
                isLight
                  ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                  : 'border-sky-500/30 bg-sky-950/40 text-sky-200 hover:bg-sky-900/50'
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-sky-500" />
              <span>枠</span>
            </button>

            {showGroupMenu && (
              <div
                className={`absolute left-0 top-full mt-2 z-50 w-72 rounded-xl border p-3 shadow-2xl space-y-2.5 ${
                  isLight
                    ? 'border-slate-200 bg-white text-slate-800'
                    : 'border-slate-700 bg-slate-900 text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">陣営・グループ枠の配置</span>
                  <button
                    type="button"
                    onClick={() => setShowGroupMenu(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    addNodeWithNewEntity('group');
                    setShowGroupMenu(false);
                  }}
                  className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  + 単体のグループ枠を1つ追加
                </button>
                <div className="border-t border-slate-700/40 pt-2 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-400">
                    プリセットから一括配置
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {GROUP_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setGroupText(p.items)}
                        className={`rounded border px-1.5 py-0.5 text-[10.5px] ${btnBase}`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={groupText}
                    onChange={(e) => setGroupText(e.target.value)}
                    placeholder="カンマ区切りで枠名を入力"
                    className={`w-full rounded border px-2 py-1 text-xs outline-none ${
                      isLight
                        ? 'border-slate-300 bg-slate-50'
                        : 'border-slate-700 bg-slate-950'
                    }`}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex rounded-lg border border-slate-700/50 overflow-hidden text-[11px]">
                      <button
                        type="button"
                        onClick={() => setGroupOrientation('vertical')}
                        className={`px-2 py-1 ${
                          groupOrientation === 'vertical'
                            ? 'bg-indigo-600 text-white'
                            : ''
                        }`}
                      >
                        横並び
                      </button>
                      <button
                        type="button"
                        onClick={() => setGroupOrientation('horizontal')}
                        className={`px-2 py-1 ${
                          groupOrientation === 'horizontal'
                            ? 'bg-indigo-600 text-white'
                            : ''
                        }`}
                      >
                        縦並び
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        addGroupFrameBatch({
                          titles: groupText.split(/[,、]/),
                          orientation: groupOrientation,
                          color: 'sky',
                        });
                        setShowGroupMenu(false);
                      }}
                      className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      一括配置
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* クリック接続 / 切離モード ＋ 規定の関係タイプ */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setConnectMode(!connectMode)}
            title="クリックだけで人物同士の関係線を結ぶ／切り離すモード"
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
              connectMode
                ? 'border-emerald-500 bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                : isLight
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>{connectMode ? '接続モード中' : '接続 / 切離'}</span>
          </button>

          <select
            value={defaultRelationType}
            onChange={(e) => setDefaultRelationType(e.target.value as RelationType)}
            title="新しく結ぶ関係線のデフォルト種別"
            className={`rounded-lg border px-2 py-1.5 text-[11px] outline-none ${
              isLight
                ? 'border-slate-200 bg-slate-50 text-slate-700'
                : 'border-slate-700 bg-slate-950 text-slate-200'
            }`}
          >
            {(Object.keys(RELATION_TYPE_META) as RelationType[]).map((rt) => (
              <option key={rt} value={rt}>
                線種: {RELATION_TYPE_META[rt].shortLabel}
              </option>
            ))}
          </select>
        </div>

        {/* Undo/Redo・自動整列・被り解消・全最小化・全体表示（RouteWeaver 共通グループ順） */}
        <div className={`flex items-center gap-0.5 rounded-xl border p-1 ${groupBoxClass}`}>
          <button
            type="button"
            disabled={pastCount === 0}
            onClick={undo}
            title="元に戻す (Ctrl+Z)"
            className={`rounded-lg p-1.5 disabled:opacity-30 transition ${toolBtnClass}`}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={futureCount === 0}
            onClick={redo}
            title="やり直す (Ctrl+Y)"
            className={`rounded-lg p-1.5 disabled:opacity-30 transition ${toolBtnClass}`}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <div className={`mx-0.5 h-4 w-px ${isLight ? 'bg-slate-300' : 'bg-slate-800'}`} />

          <button
            type="button"
            onClick={() => autoLayoutActiveBoard('radial')}
            title="中心人物を中央に放射状へ自動整列（エコマップ標準）"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              layoutMode === 'radial' ? layoutActiveClass : toolBtnClass
            }`}
          >
            <Orbit className="h-3.5 w-3.5 text-amber-500" />
            <span className="hidden xl:inline">放射整列</span>
          </button>
          <button
            type="button"
            onClick={() => autoLayoutActiveBoard('circle')}
            title="全員を円周上に配置（相関図標準）"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              layoutMode === 'circle' ? layoutActiveClass : toolBtnClass
            }`}
          >
            <CircleDot className="h-3.5 w-3.5 text-sky-500" />
            <span className="hidden xl:inline">円形</span>
          </button>
          <button
            type="button"
            onClick={() => autoLayoutActiveBoard('affiliation')}
            title="所属・陣営ごとに列へまとめて整列"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              layoutMode === 'affiliation' ? layoutActiveClass : toolBtnClass
            }`}
          >
            <Columns3 className="h-3.5 w-3.5 text-emerald-500" />
            <span className="hidden xl:inline">陣営別</span>
          </button>
          <button
            type="button"
            onClick={() => autoLayoutActiveBoard('genogram')}
            title="ジェノグラム・世代別に家系図として自動整列"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              layoutMode === 'genogram' ? layoutActiveClass : toolBtnClass
            }`}
          >
            <GitFork className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden xl:inline">家系図</span>
          </button>

          <button
            type="button"
            onClick={resolveOverlapsActiveBoard}
            title={`被りを解消（適用中: ${layoutModeLabel}）`}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
              isLight
                ? 'text-amber-800 hover:bg-amber-100'
                : 'text-amber-300 hover:bg-slate-800'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5 text-amber-500" />
            <span>被り解消</span>
          </button>

          <div className={`mx-0.5 h-4 w-px ${isLight ? 'bg-slate-300' : 'bg-slate-800'}`} />

          <button
            type="button"
            onClick={() => setAllNodesMinimized(!allMinimized)}
            title={
              allMinimized
                ? 'すべてのノードを通常表示に展開'
                : 'すべてのノードを最小表示に折りたたむ'
            }
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${toolBtnClass}`}
          >
            {allMinimized ? (
              <>
                <Maximize2 className="h-3.5 w-3.5 text-sky-500" />
                <span>全展開</span>
              </>
            ) : (
              <>
                <Minimize2 className="h-3.5 w-3.5 text-sky-500" />
                <span>全最小化</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={requestFitView}
            title="ボード全体が一画面に収まるように表示を調整します"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${toolBtnClass}`}
          >
            <Maximize className="h-3.5 w-3.5 text-emerald-500" />
            <span>全体表示</span>
          </button>
        </div>
      </div>

      {/* 右側（RouteWeaver 共通配置）：テーマ切替 → 検索 → フィルタ → 関係フォーカス → 項目設定 → 書き出し → 右パネル開閉 */}
      <div className="flex flex-wrap items-center gap-1.5">
        {/* 背景テーマ切替（通常ライト / ペーパー / ダーク） */}
        <div
          className={`flex items-center rounded-xl border p-0.5 ${groupBoxClass}`}
          title="背景・画面テーマを切り替え（通常ライト / ペーパー / ダーク）"
        >
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = uiTheme === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => setUiTheme(opt.mode)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* 検索ボックス */}
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="キャラ検索..."
            className={`w-36 rounded-lg border pl-7 pr-6 py-1 text-xs outline-none transition focus:w-44 ${
              isLight
                ? 'border-slate-300 bg-slate-50 text-slate-800 focus:border-indigo-400'
                : 'border-slate-700 bg-slate-950 text-slate-100 focus:border-indigo-400'
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 text-slate-400 hover:text-slate-200"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {affiliations.length > 0 && (
          <select
            value={filterAffiliation}
            onChange={(e) => setFilterAffiliation(e.target.value)}
            className={`max-w-[120px] rounded-lg border px-2 py-1 text-xs outline-none ${
              isLight
                ? 'border-slate-300 bg-white text-slate-800'
                : 'border-slate-700 bg-slate-950 text-slate-200'
            }`}
          >
            <option value="">すべての{project.affiliationLabel.split('/')[0]}</option>
            {affiliations.map((aff) => (
              <option key={aff} value={aff}>
                {aff}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => setFocusHighlightEnabled(!focusHighlightEnabled)}
          title="人物をホバー／選択したとき、その人物に直接繋がる関係線と相手だけを強調表示する"
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            focusHighlightEnabled
              ? isLight
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                : 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
              : isLight
              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">関係フォーカス</span>
        </button>

        <button
          type="button"
          onClick={onOpenCustomFields}
          title="キャラクター設定のカスタム項目を編集"
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            isLight
              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-500" />
          <span>項目設定</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title="画像(PNG/SVG)・Markdown設定資料集・JSON書き出し"
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 transition"
        >
          <Download className="h-3.5 w-3.5" />
          <span>書き出し</span>
        </button>

        <button
          type="button"
          onClick={onToggleRight}
          title="右パネルを開閉"
          className={`rounded-lg p-1.5 transition ${toolBtnClass}`}
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
