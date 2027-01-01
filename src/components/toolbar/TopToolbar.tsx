import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  ChevronDown,
  ChevronUp,
  Check,
  Filter,
  Upload,
  Network,
  PenTool,
  GitCompare,
  BoxSelect,
} from 'lucide-react';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import type {
  AccentColor,
  EcoNodeKind,
  RelationType,
  UiThemeMode,
} from '../../types/ecomap';
import {
  ECO_NODE_KIND_META,
  RELATION_TYPE_META,
  UI_THEMES,
} from '../../utils/colors';
import { collectSearchMatches } from '../../utils/search';
import { getEntityAffiliations } from '../../utils/affiliations';

interface TopToolbarProps {
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenCustomFields: () => void;
  onOpenExport: () => void;
  onOpenQuickImport: () => void;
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
  onOpenQuickImport,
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
  const selectionMode = useEcoMapStore((s) => s.selectionMode);
  const setSelectionMode = useEcoMapStore((s) => s.setSelectionMode);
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
  const filterKind = useEcoMapStore((s) => s.filterKind);
  const setFilterKind = useEcoMapStore((s) => s.setFilterKind);
  const filterRelationType = useEcoMapStore((s) => s.filterRelationType);
  const setFilterRelationType = useEcoMapStore((s) => s.setFilterRelationType);
  const filterMinStrength = useEcoMapStore((s) => s.filterMinStrength);
  const setFilterMinStrength = useEcoMapStore((s) => s.setFilterMinStrength);
  const focusHopDepth = useEcoMapStore((s) => s.focusHopDepth);
  const setFocusHopDepth = useEcoMapStore((s) => s.setFocusHopDepth);
  const sketchStyle = useEcoMapStore((s) => s.sketchStyle);
  const setSketchStyle = useEcoMapStore((s) => s.setSketchStyle);
  const diffCompareBoardId = useEcoMapStore((s) => s.diffCompareBoardId);
  const setDiffCompareBoardId = useEcoMapStore((s) => s.setDiffCompareBoardId);
  const requestFocusNode = useEcoMapStore((s) => s.requestFocusNode);
  const requestFocusEdge = useEcoMapStore((s) => s.requestFocusEdge);

  const [showGroupMenu, setShowGroupMenu] = useState(false);
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);
  const [showViewMenu, setShowViewMenu] = useState(false);
  const [groupText, setGroupText] = useState('味方陣営, 中立勢力, 敵対陣営');
  const [groupOrientation, setGroupOrientation] = useState<'horizontal' | 'vertical'>('vertical');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);
  const [matchCursor, setMatchCursor] = useState(0);

  const entityMap = useMemo(
    () => new Map(project.entities.map((e) => [e.id, e])),
    [project.entities]
  );

  const searchMatches = useMemo(
    () =>
      collectSearchMatches(
        board,
        entityMap,
        searchQuery,
        filterAffiliation,
        filterKind
      ),
    [board, entityMap, searchQuery, filterAffiliation, filterKind]
  );

  const hasActiveSearchOrFilter =
    searchQuery.trim() !== '' ||
    filterAffiliation.trim() !== '' ||
    filterKind !== '';

  useEffect(() => {
    setMatchCursor(0);
  }, [searchQuery, filterAffiliation, filterKind, board.id]);

  // Ctrl+F / Cmd+F で検索欄へフォーカス
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (document.querySelector('[data-modal-open="true"]')) return;
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const focusMatchAt = (index: number) => {
    if (searchMatches.length === 0) return;
    const normalized =
      ((index % searchMatches.length) + searchMatches.length) %
      searchMatches.length;
    setMatchCursor(normalized);
    const target = searchMatches[normalized];
    if (target.type === 'node') {
      requestFocusNode(target.id);
    } else {
      requestFocusEdge(target.id);
    }
  };

  const cardNodes = useMemo(
    () => board.nodes.filter((n) => n.data.kind !== 'group'),
    [board.nodes]
  );
  const allMinimized =
    cardNodes.length > 0 && cardNodes.every((n) => Boolean(n.data.minimized));

  const affiliations = useMemo(() => {
    const set = new Set<string>();
    for (const e of project.entities) {
      for (const aff of getEntityAffiliations(e)) {
        set.add(aff);
      }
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
      : layoutMode === 'force'
      ? '力学配置ルール'
      : '現在配置ベース';

  const hasActiveAnalysisFilter =
    filterRelationType !== '' ||
    filterMinStrength > 1 ||
    focusHopDepth === 2 ||
    sketchStyle ||
    Boolean(diffCompareBoardId && diffCompareBoardId !== board.id);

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

        {/* 範囲選択モード・クリック接続 / 切離モード ＋ 規定の関係タイプ */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectionMode(!selectionMode)}
            title="ドラッグで範囲選択し、複数ノード・関係線の設定を一括変更するモード（通常時は Shift+ドラッグでも範囲選択可）"
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
              selectionMode
                ? 'border-indigo-500 bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : isLight
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                : 'border-indigo-500/40 bg-indigo-950/40 text-indigo-300 hover:bg-indigo-900/50'
            }`}
          >
            <BoxSelect className="h-3.5 w-3.5" />
            <span>{selectionMode ? '範囲選択中' : '範囲選択'}</span>
          </button>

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

          {/* 整列ドロップダウンメニュー（放射・円形・陣営別・家系図・被り解消を1つに集約） */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowLayoutMenu((v) => !v)}
              title={`自動整列・被り解消（現在: ${layoutModeLabel}）`}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                showLayoutMenu ? layoutActiveClass : toolBtnClass
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-amber-500" />
              <span>整列</span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            {showLayoutMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowLayoutMenu(false)}
                />
                <div
                  className={`absolute left-0 top-full mt-2 z-50 w-56 rounded-xl border p-1.5 shadow-2xl space-y-0.5 ${
                    isLight
                      ? 'border-slate-200 bg-white text-slate-800'
                      : 'border-slate-700 bg-slate-900 text-slate-100'
                  }`}
                >
                  <div className="px-2 py-1 text-[10px] font-bold text-slate-400">
                    自動配置ルール
                  </div>
                  {(
                    [
                      {
                        mode: 'radial' as const,
                        label: '放射整列（中心人物）',
                        icon: Orbit,
                        iconCls: 'text-amber-500',
                      },
                      {
                        mode: 'circle' as const,
                        label: '円形配置（相関図）',
                        icon: CircleDot,
                        iconCls: 'text-sky-500',
                      },
                      {
                        mode: 'affiliation' as const,
                        label: '陣営・所属別',
                        icon: Columns3,
                        iconCls: 'text-emerald-500',
                      },
                      {
                        mode: 'genogram' as const,
                        label: '家系図（世代別）',
                        icon: GitFork,
                        iconCls: 'text-amber-400',
                      },
                      {
                        mode: 'force' as const,
                        label: '力学配置（関係の強さ）',
                        icon: Network,
                        iconCls: 'text-violet-500',
                      },
                    ] as const
                  ).map((item) => {
                    const ItemIcon = item.icon;
                    const active = layoutMode === item.mode;
                    return (
                      <button
                        key={item.mode}
                        type="button"
                        onClick={() => {
                          autoLayoutActiveBoard(item.mode);
                          setShowLayoutMenu(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-medium transition ${
                          active
                            ? layoutActiveClass
                            : isLight
                            ? 'hover:bg-slate-100'
                            : 'hover:bg-slate-800'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <ItemIcon className={`h-3.5 w-3.5 ${item.iconCls}`} />
                          <span>{item.label}</span>
                        </span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}

                  <div
                    className={`my-1 border-t ${
                      isLight ? 'border-slate-200' : 'border-slate-800'
                    }`}
                  />

                  <button
                    type="button"
                    onClick={() => {
                      resolveOverlapsActiveBoard();
                      setShowLayoutMenu(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-semibold transition ${
                      isLight
                        ? 'text-amber-800 hover:bg-amber-50'
                        : 'text-amber-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <LayoutGrid className="h-3.5 w-3.5 text-amber-500" />
                      <span>被りを解消</span>
                    </span>
                    <span className="text-[10px] opacity-65">
                      {layoutMode === 'free' ? '現在配置' : 'ルール継承'}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>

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

        {/* 検索ボックス（件数表示・Enter/Shift+Enter巡回・Ctrl+F・IME変換保護） */}
        <div
          className={`flex items-center gap-1 rounded-lg border px-1.5 py-0.5 transition ${
            isLight
              ? 'border-slate-300 bg-slate-50 focus-within:border-indigo-400'
              : 'border-slate-700 bg-slate-950 focus-within:border-indigo-400'
          }`}
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={() => {
              isComposingRef.current = false;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (isComposingRef.current || e.nativeEvent.isComposing) return;
                e.preventDefault();
                if (searchMatches.length > 0) {
                  focusMatchAt(e.shiftKey ? matchCursor - 1 : matchCursor + 1);
                }
              } else if (e.key === 'Escape') {
                searchInputRef.current?.blur();
              }
            }}
            placeholder="検索 (Ctrl+F)..."
            title="人物・関係ラベルを検索（Enterで次へ / Shift+Enterで前へ）"
            className={`w-28 bg-transparent py-0.5 text-xs outline-none transition focus:w-36 ${
              isLight ? 'text-slate-800' : 'text-slate-100'
            }`}
          />

          {hasActiveSearchOrFilter && (
            <div className="flex items-center gap-0.5 shrink-0">
              <span
                className={`px-1 text-[10.5px] font-semibold tabular-nums ${
                  searchMatches.length > 0
                    ? isLight
                      ? 'text-indigo-700'
                      : 'text-indigo-300'
                    : isLight
                    ? 'text-rose-600'
                    : 'text-rose-400'
                }`}
              >
                {searchMatches.length > 0
                  ? `${Math.min(matchCursor + 1, searchMatches.length)} / ${searchMatches.length}`
                  : '0件'}
              </span>
              {searchMatches.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => focusMatchAt(matchCursor - 1)}
                    title="前の一致へ (Shift+Enter)"
                    className={`rounded p-0.5 transition ${
                      isLight
                        ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <ChevronUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => focusMatchAt(matchCursor + 1)}
                    title="次の一致へ (Enter)"
                    className={`rounded p-0.5 transition ${
                      isLight
                        ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <ChevronDown className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          )}

          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              title="検索をクリア"
              className="text-slate-400 hover:text-slate-200"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* 種別絞り込みセレクト */}
        <select
          value={filterKind}
          onChange={(e) => setFilterKind(e.target.value as EcoNodeKind | '')}
          title="要素の種別で絞り込み"
          className={`max-w-[96px] rounded-lg border px-2 py-1 text-xs outline-none ${
            isLight
              ? 'border-slate-300 bg-white text-slate-800'
              : 'border-slate-700 bg-slate-950 text-slate-200'
          }`}
        >
          <option value="">全種別</option>
          {(
            ['character', 'organization', 'place', 'concept', 'note'] as Exclude<
              EcoNodeKind,
              'group'
            >[]
          ).map((k) => (
            <option key={k} value={k}>
              {ECO_NODE_KIND_META[k].shortLabel}
            </option>
          ))}
        </select>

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
          title="人物をホバー／選択したとき、その人物に繋がる関係線と相手だけを強調表示する"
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
          <span className="hidden xl:inline">
            フォーカス{focusHighlightEnabled && focusHopDepth === 2 ? '(2次)' : ''}
          </span>
        </button>

        {/* 表示・分析ポップオーバー（関係フィルタ・Nホップ・手描き風・ボード間差分比較） */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowViewMenu((v) => !v)}
            title="関係フィルタ・Nホップ範囲・手描き風スタイル・ボード間差分比較"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              hasActiveAnalysisFilter || showViewMenu
                ? isLight
                  ? 'border-violet-300 bg-violet-50 text-violet-800'
                  : 'border-violet-500/50 bg-violet-500/20 text-violet-200'
                : isLight
                ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Filter className="h-3.5 w-3.5 text-violet-500" />
            <span>表示・分析</span>
            {hasActiveAnalysisFilter && (
              <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
            )}
          </button>

          {showViewMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowViewMenu(false)}
              />
              <div
                className={`absolute right-0 top-full mt-2 z-50 w-72 rounded-xl border p-3.5 shadow-2xl space-y-3 text-xs ${
                  isLight
                    ? 'border-slate-200 bg-white text-slate-800'
                    : 'border-slate-700 bg-slate-900 text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">表示・分析フィルタ</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterRelationType('');
                      setFilterMinStrength(1);
                      setFocusHopDepth(1);
                      setDiffCompareBoardId(null);
                    }}
                    className="text-[11px] text-indigo-500 hover:underline"
                  >
                    リセット
                  </button>
                </div>

                {/* 関係種別フィルタ */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">
                    関係種別で絞り込み（Kumu式レンズ）
                  </label>
                  <select
                    value={filterRelationType}
                    onChange={(e) =>
                      setFilterRelationType(e.target.value as RelationType | '')
                    }
                    className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${
                      isLight
                        ? 'border-slate-300 bg-slate-50 text-slate-800'
                        : 'border-slate-700 bg-slate-950 text-slate-200'
                    }`}
                  >
                    <option value="">すべての関係線を表示</option>
                    {(Object.keys(RELATION_TYPE_META) as RelationType[]).map((rt) => (
                      <option key={rt} value={rt}>
                        {RELATION_TYPE_META[rt].label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 最小強度フィルタ */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-400">最小関係強度</span>
                    <span className="font-bold text-amber-500">
                      ★{filterMinStrength} 以上
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={filterMinStrength}
                    onChange={(e) => setFilterMinStrength(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>

                {/* Nホップフォーカス */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-400">
                    関係フォーカスの到達範囲
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFocusHopDepth(1)}
                      className={`rounded-lg border py-1 text-[11px] font-semibold transition ${
                        focusHopDepth === 1
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : btnBase
                      }`}
                    >
                      1次関係（直接）
                    </button>
                    <button
                      type="button"
                      onClick={() => setFocusHopDepth(2)}
                      className={`rounded-lg border py-1 text-[11px] font-semibold transition ${
                        focusHopDepth === 2
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : btnBase
                      }`}
                    >
                      2次関係（友達の友達）
                    </button>
                  </div>
                </div>

                {/* ボード間差分比較 */}
                {project.boards.length >= 2 && (
                  <div className="space-y-1 border-t border-slate-500/20 pt-2.5">
                    <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                      <GitCompare className="h-3.5 w-3.5 text-emerald-500" />
                      別ボードとの変化（差分）比較
                    </label>
                    <select
                      value={diffCompareBoardId ?? ''}
                      onChange={(e) =>
                        setDiffCompareBoardId(e.target.value || null)
                      }
                      className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${
                        isLight
                          ? 'border-slate-300 bg-slate-50 text-slate-800'
                          : 'border-slate-700 bg-slate-950 text-slate-200'
                      }`}
                    >
                      <option value="">差分比較なし</option>
                      {project.boards
                        .filter((b) => b.id !== board.id)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            比較元: {b.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {/* Excalidraw風 手描きスタイル */}
                <div className="border-t border-slate-500/20 pt-2.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <PenTool className="h-3.5 w-3.5 text-amber-500" />
                      手描き風（Sketch）スタイル
                    </span>
                    <input
                      type="checkbox"
                      checked={sketchStyle}
                      onChange={(e) => setSketchStyle(e.target.checked)}
                    />
                  </label>
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenQuickImport}
          title="D2風テキスト一括入力・CSV・GEDCOM・埋め込みPNG/SVGから読み込み"
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
            isLight
              ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
              : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
          }`}
        >
          <Upload className="h-3.5 w-3.5 text-indigo-500" />
          <span>取込・一括</span>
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
