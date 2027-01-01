import React, { useMemo, useState } from 'react';
import {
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
  LayoutGrid,
  Star,
  Link2,
  Eye,
  Minimize2,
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
  const setFocusNode = useEcoMapStore((s) => s.setFocusNode);
  const createFocusEcoMapBoard = useEcoMapStore(
    (s) => s.createFocusEcoMapBoard
  );
  const setAllNodesMinimized = useEcoMapStore((s) => s.setAllNodesMinimized);

  const searchQuery = useEcoMapStore((s) => s.searchQuery);
  const setSearchQuery = useEcoMapStore((s) => s.setSearchQuery);
  const filterAffiliation = useEcoMapStore((s) => s.filterAffiliation);
  const setFilterAffiliation = useEcoMapStore((s) => s.setFilterAffiliation);

  const [showGroupMenu, setShowGroupMenu] = useState(false);
  const [groupText, setGroupText] = useState('味方陣営, 中立勢力, 敵対陣営');
  const [groupOrientation, setGroupOrientation] = useState<'horizontal' | 'vertical'>('vertical');

  const [showFocusMenu, setShowFocusMenu] = useState(false);
  const [focusCreateEntityId, setFocusCreateEntityId] = useState<string>('');
  const [focusCreateNewName, setFocusCreateNewName] = useState<string>('');
  const [focusIncludeRelated, setFocusIncludeRelated] = useState<boolean>(true);

  const entityMap = useMemo(
    () => new Map(project.entities.map((e) => [e.id, e])),
    [project.entities]
  );

  const cardNodes = useMemo(
    () => board.nodes.filter((n) => n.data.kind !== 'group'),
    [board.nodes]
  );
  const currentFocusNode = useMemo(
    () => cardNodes.find((n) => n.data.isFocus) ?? null,
    [cardNodes]
  );
  const currentFocusName = useMemo(() => {
    if (!currentFocusNode) return null;
    const ent = currentFocusNode.data.entityId
      ? entityMap.get(currentFocusNode.data.entityId)
      : undefined;
    return ent?.name ?? currentFocusNode.data.title ?? '（無題）';
  }, [currentFocusNode, entityMap]);
  const allMinimized =
    cardNodes.length > 0 && cardNodes.every((n) => Boolean(n.data.minimized));

  const affiliations = useMemo(() => {
    const set = new Set<string>();
    for (const e of project.entities) {
      if (e.affiliation.trim()) set.add(e.affiliation.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ja'));
  }, [project.entities]);

  const btnBase = isLight
    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
    : 'border-slate-700/80 bg-slate-800/80 text-slate-200 hover:bg-slate-700';

  return (
    <header
      className={`relative z-20 flex flex-wrap items-center gap-2 border-b px-3 py-2 text-xs select-none transition-colors ${palette.panelBorderClass} ${palette.panelBgClass}`}
    >
      {/* 戻るボタン（別マップジャンプ後） */}
      {boardHistory.length > 0 && (
        <button
          type="button"
          onClick={goBackBoard}
          title="前のマップに戻る"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-semibold transition ${btnBase}`}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          戻る
        </button>
      )}

      {/* クイック追加バー */}
      <div className="flex items-center gap-1">
        {QUICK_NODE_BUTTONS.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.kind}
              type="button"
              onClick={() => addNodeWithNewEntity(btn.kind)}
              title={`${btn.label}を新規追加`}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium transition ${btnBase}`}
            >
              <Icon className={`h-3.5 w-3.5 ${isLight ? btn.accentLight : btn.accentDark}`} />
              <span>{btn.label}</span>
            </button>
          );
        })}

        {/* 陣営枠メニュー */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowGroupMenu((v) => !v)}
            title="陣営・エリア枠を配置"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium transition ${btnBase}`}
          >
            <Layers className={`h-3.5 w-3.5 ${isLight ? 'text-sky-600' : 'text-sky-300'}`} />
            <span>枠</span>
          </button>

          {showGroupMenu && (
            <div
              className={`absolute left-0 top-9 z-40 w-72 rounded-xl border p-3 shadow-2xl space-y-2.5 ${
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

      <div className="h-5 w-px bg-slate-500/25" />

      {/* クリック接続モード ＋ 規定の関係タイプ */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setConnectMode(!connectMode)}
          title="クリックだけで人物同士の関係線を結ぶ／切り離すモード"
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold transition ${
            connectMode
              ? 'border-emerald-400 bg-emerald-600 text-white shadow'
              : btnBase
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>{connectMode ? '接続中' : '関係接続'}</span>
        </button>

        <select
          value={defaultRelationType}
          onChange={(e) => setDefaultRelationType(e.target.value as RelationType)}
          title="新しく結ぶ関係線のデフォルト種別"
          className={`rounded-lg border px-2 py-1 text-[11px] outline-none ${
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

      <div className="h-5 w-px bg-slate-500/25" />

      {/* 自動整列（エコマップ専用：中心エコマップ / 中心放射 / 円形 / 陣営別 / 被り解消） */}
      <div className="flex items-center gap-1">
        {/* 中心エコマップメニュー（中心人物の指定・中心配置・新規中心エコマップ作成） */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowFocusMenu((v) => !v);
              setShowGroupMenu(false);
            }}
            title="中心人物を中心に置いたエコマップの作成・中心人物の切替"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-semibold transition ${
              showFocusMenu
                ? 'border-amber-400 bg-amber-500/20 text-amber-400'
                : isLight
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
            }`}
          >
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>中心マップ</span>
          </button>

          {showFocusMenu && (
            <div
              className={`absolute left-0 top-9 z-40 w-80 rounded-xl border p-3.5 shadow-2xl space-y-3 ${
                isLight
                  ? 'border-slate-200 bg-white text-slate-800'
                  : 'border-slate-700 bg-slate-900 text-slate-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  中心人物エコマップ
                </span>
                <button
                  type="button"
                  onClick={() => setShowFocusMenu(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* 1. 現在のマップで中心人物を選んで放射配置 */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-400">
                  現在のマップの中心人物を変更して中央配置
                </div>
                {currentFocusName && (
                  <div className="text-[10.5px] text-amber-400">
                    現在の中心: <strong>{currentFocusName}</strong>
                  </div>
                )}
                {cardNodes.length > 0 ? (
                  <div className="flex gap-1.5">
                    <select
                      value={currentFocusNode?.id ?? ''}
                      onChange={(e) => {
                        if (e.target.value) {
                          setFocusNode(e.target.value, true);
                          setShowFocusMenu(false);
                        }
                      }}
                      className={`min-w-0 flex-1 rounded-lg border px-2 py-1.5 text-xs outline-none ${
                        isLight
                          ? 'border-slate-300 bg-slate-50 text-slate-800'
                          : 'border-slate-700 bg-slate-950 text-slate-100'
                      }`}
                    >
                      <option value="">中心人物を選択...</option>
                      {cardNodes.map((n) => {
                        const ent = n.data.entityId
                          ? entityMap.get(n.data.entityId)
                          : undefined;
                        return (
                          <option key={n.id} value={n.id}>
                            {ent?.name ?? n.data.title ?? '（無題）'}
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        autoLayoutActiveBoard('radial');
                        setShowFocusMenu(false);
                      }}
                      className="shrink-0 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 transition"
                    >
                      整列
                    </button>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400">
                    このマップにまだ人物がいません
                  </div>
                )}
              </div>

              {/* 2. 中心人物を中心に置いた新しいエコマップを作成 */}
              <div className="border-t border-slate-700/40 pt-3 space-y-2">
                <div className="text-[11px] font-semibold text-slate-400">
                  中心人物を中心に置いた新規エコマップを作成
                </div>
                <select
                  value={focusCreateEntityId}
                  onChange={(e) => setFocusCreateEntityId(e.target.value)}
                  className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${
                    isLight
                      ? 'border-slate-300 bg-slate-50 text-slate-800'
                      : 'border-slate-700 bg-slate-950 text-slate-100'
                  }`}
                >
                  <option value="">＋ 新しい中心人物を作成して配置</option>
                  {project.entities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.name}
                      {ent.affiliation ? `（${ent.affiliation}）` : ''}
                    </option>
                  ))}
                </select>

                {!focusCreateEntityId && (
                  <input
                    type="text"
                    value={focusCreateNewName}
                    onChange={(e) => setFocusCreateNewName(e.target.value)}
                    placeholder="中心人物の名前（例: 本人 / 主人公）"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${
                      isLight
                        ? 'border-slate-300 bg-slate-50 text-slate-800'
                        : 'border-slate-700 bg-slate-950 text-slate-100'
                    }`}
                  />
                )}

                {focusCreateEntityId && (
                  <label className="flex items-start gap-2 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={focusIncludeRelated}
                      onChange={(e) => setFocusIncludeRelated(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span className="leading-snug text-slate-400">
                      既存マップからこの人物と関係のある人物・組織・関係線を引き継いで周囲に放射配置する
                    </span>
                  </label>
                )}

                <button
                  type="button"
                  onClick={() => {
                    createFocusEcoMapBoard({
                      centerEntityId: focusCreateEntityId || undefined,
                      newCenterName: focusCreateNewName || undefined,
                      includeRelated: Boolean(focusCreateEntityId) && focusIncludeRelated,
                    });
                    setFocusCreateNewName('');
                    setShowFocusMenu(false);
                  }}
                  className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition shadow"
                >
                  中心エコマップを作成
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => autoLayoutActiveBoard('radial')}
          title="中心人物を中央に放射状へ自動整列（エコマップ標準）"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition ${btnBase}`}
        >
          <Orbit className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden xl:inline">放射整列</span>
        </button>
        <button
          type="button"
          onClick={() => autoLayoutActiveBoard('circle')}
          title="全員を円周上に均等配置（相関図標準）"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition ${btnBase}`}
        >
          <CircleDot className="h-3.5 w-3.5 text-sky-400" />
          <span className="hidden xl:inline">円形</span>
        </button>
        <button
          type="button"
          onClick={() => autoLayoutActiveBoard('affiliation')}
          title="所属・陣営ごとに列へまとめて整列"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition ${btnBase}`}
        >
          <Columns3 className="h-3.5 w-3.5 text-emerald-400" />
          <span className="hidden xl:inline">陣営別</span>
        </button>
        <button
          type="button"
          onClick={resolveOverlapsActiveBoard}
          title="関係線・ラベル・陣営枠が最も見やすくなるように被りを解消して最適配置"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition ${btnBase}`}
        >
          <LayoutGrid className="h-3.5 w-3.5 text-violet-400" />
          <span className="hidden lg:inline">被り解消</span>
        </button>
        <button
          type="button"
          onClick={() => setFocusHighlightEnabled(!focusHighlightEnabled)}
          title="人物をホバー／選択したとき、その人物に直接繋がる関係線と相手だけを強調表示する"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium transition ${
            focusHighlightEnabled
              ? isLight
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                : 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
              : btnBase
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">関係フォーカス</span>
        </button>

        <button
          type="button"
          onClick={() => setAllNodesMinimized(!allMinimized)}
          title={allMinimized ? 'すべて詳細表示に戻す' : 'すべて最小表示に折りたたむ'}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition ${btnBase}`}
        >
          {allMinimized ? (
            <Maximize2 className="h-3.5 w-3.5" />
          ) : (
            <Minimize2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Undo / Redo */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={pastCount === 0}
          onClick={undo}
          title="元に戻す (Ctrl+Z)"
          className={`rounded-lg border p-1.5 disabled:opacity-35 transition ${btnBase}`}
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={futureCount === 0}
          onClick={redo}
          title="やり直す (Ctrl+Y)"
          className={`rounded-lg border p-1.5 disabled:opacity-35 transition ${btnBase}`}
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 右寄せ：検索・陣営フィルタ・カスタム項目・書き出し・テーマ */}
      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="キャラ検索..."
            className={`w-36 rounded-lg border pl-7 pr-6 py-1 text-xs outline-none transition focus:w-44 ${
              isLight
                ? 'border-slate-200 bg-slate-50 text-slate-800 focus:border-indigo-400'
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
            className={`max-w-[120px] rounded-lg border px-2 py-1 text-[11px] outline-none ${
              isLight
                ? 'border-slate-200 bg-slate-50 text-slate-700'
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
          onClick={onOpenCustomFields}
          title="キャラクター設定のカスタム項目を編集"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium transition ${btnBase}`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">項目設定</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title="画像(PNG/SVG)・Markdown設定資料集・JSON書き出し"
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 font-semibold text-white hover:bg-indigo-500 transition shadow-sm"
        >
          <Download className="h-3.5 w-3.5" />
          <span>書き出し</span>
        </button>

        {/* 3テーマ切替（通常ライト / ペーパー / ダーク：RouteWeaver と同様のラベル付き切替） */}
        <div
          className={`flex items-center rounded-xl border p-0.5 ${
            isLight
              ? 'border-slate-200 bg-slate-100/90'
              : 'border-slate-700 bg-slate-950'
          }`}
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
      </div>
    </header>
  );
};
