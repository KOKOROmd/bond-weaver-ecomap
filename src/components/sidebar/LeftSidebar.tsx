import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Copy,
  Trash2,
  ChevronUp,
  ChevronDown,
  Grid2x2,
  FolderPlus,
  Upload,
  RotateCcw,
  Map as MapIcon,
  UserPlus,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import { ACCENT_COLORS, ECO_NODE_KIND_META, UI_THEMES } from '../../utils/colors';
import { ECO_PRESET_META } from '../../data/presets';
import { parseImportedProjectJson } from '../../utils/exporters';
import {
  formatEntityAffiliations,
  getEntityAffiliations,
} from '../../utils/affiliations';
import type { AccentColor, EcoProjectPreset } from '../../types/ecomap';

interface LeftSidebarProps {
  onOpenMatrix: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({ onOpenMatrix }) => {
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];
  const isLight = palette.isLight;

  const projects = useEcoMapStore((s) => s.projects);
  const activeProjectId = useEcoMapStore((s) => s.activeProjectId);
  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );
  const activeBoard = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const switchProject = useEcoMapStore((s) => s.switchProject);
  const createProject = useEcoMapStore((s) => s.createProject);
  const resetSampleProject = useEcoMapStore((s) => s.resetSampleProject);
  const deleteProject = useEcoMapStore((s) => s.deleteProject);
  const importProjectJson = useEcoMapStore((s) => s.importProjectJson);

  const setActiveBoard = useEcoMapStore((s) => s.setActiveBoard);
  const addBoard = useEcoMapStore((s) => s.addBoard);
  const duplicateBoard = useEcoMapStore((s) => s.duplicateBoard);
  const deleteBoard = useEcoMapStore((s) => s.deleteBoard);
  const moveBoardOrder = useEcoMapStore((s) => s.moveBoardOrder);

  const placeEntityOnActiveBoard = useEcoMapStore(
    (s) => s.placeEntityOnActiveBoard
  );
  const addNodeWithNewEntity = useEcoMapStore((s) => s.addNodeWithNewEntity);
  const deleteEntity = useEcoMapStore((s) => s.deleteEntity);

  const [activeTab, setActiveTab] = useState<'boards' | 'roster'>('boards');
  const [rosterSearch, setRosterSearch] = useState('');
  const [unplacedOnly, setUnplacedOnly] = useState(false);

  const [showAddBoard, setShowAddBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [newBoardCat, setNewBoardCat] = useState('全体相関図');
  const [newBoardEra, setNewBoardEra] = useState('');
  const [newBoardColor, setNewBoardColor] = useState<AccentColor>('indigo');

  const [showNewProjModal, setShowNewProjModal] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjPreset, setNewProjPreset] = useState<EcoProjectPreset>('creative');

  useEffect(() => {
    if (!showNewProjModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowNewProjModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showNewProjModal]);

  const groupedBoards = useMemo(() => {
    const groups: { category: string; items: typeof project.boards }[] = [];
    const map = new Map<string, typeof project.boards>();
    for (const b of project.boards) {
      const cat = b.category || '未分類';
      if (!map.has(cat)) {
        const arr: typeof project.boards = [];
        map.set(cat, arr);
        groups.push({ category: cat, items: arr });
      }
      map.get(cat)!.push(b);
    }
    return groups;
  }, [project.boards]);

  const placedEntityIds = useMemo(
    () =>
      new Set(
        activeBoard.nodes
          .map((n) => n.data.entityId)
          .filter((id): id is string => Boolean(id))
      ),
    [activeBoard.nodes]
  );

  const filteredEntities = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return project.entities.filter((e) => {
      if (unplacedOnly && placedEntityIds.has(e.id)) return false;
      if (!q) return true;
      return [
        e.name,
        e.ruby,
        e.role,
        getEntityAffiliations(e).join(' '),
        e.tagline,
        e.tags.join(' '),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [project.entities, rosterSearch, unplacedOnly, placedEntityIds]);

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedProjectJson(String(reader.result));
      if (parsed) {
        importProjectJson(parsed);
      } else {
        alert('有効なBondWeaverプロジェクトJSONファイルではありません。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const borderCls = palette.panelBorderClass;
  const inputCls = isLight
    ? 'border-slate-300 bg-white/80 text-slate-800 focus:border-indigo-500'
    : 'border-slate-700 bg-slate-950 text-slate-100 focus:border-indigo-400';

  return (
    <aside
      className={`flex h-full w-72 shrink-0 flex-col border-r select-none transition-colors ${palette.panelBorderClass} ${palette.panelBgClass}`}
    >
      {/* アプリヘッダー */}
      <div className={`flex items-center justify-between border-b px-3.5 py-2.5 ${borderCls}`}>
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-rose-500 text-white shadow">
            <Users className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold tracking-tight">
              BondWeaver
            </div>
            <div className="truncate text-[10px] text-slate-400">
              人物相関・エコマップ
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenMatrix}
          title="キャラクター名簿＆関係性マトリクス（相関表）を開く"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
            isLight
              ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/30'
          }`}
        >
          <Grid2x2 className="h-3.5 w-3.5" />
          相関表
        </button>
      </div>

      {/* プロジェクト選択・管理エリア */}
      <div className={`border-b p-3 space-y-2 ${borderCls}`}>
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            プロジェクト
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowNewProjModal(true)}
              title="新規プロジェクト作成"
              className={`rounded p-1 transition ${
                isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
            <label
              title="JSONプロジェクトを読み込む"
              className={`cursor-pointer rounded p-1 transition ${
                isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                if (confirm('サンプルプロジェクトを新規追加しますか？')) {
                  resetSampleProject();
                }
              }}
              title="サンプルプロジェクトを追加"
              className={`rounded p-1 transition ${
                isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            {projects.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  if (confirm(`「${project.name}」を削除しますか？`)) {
                    deleteProject(project.id);
                  }
                }}
                title="現在のプロジェクトを削除"
                className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <select
          value={project.id}
          onChange={(e) => switchProject(e.target.value)}
          className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none ${inputCls}`}
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* タブ切替：マップ一覧 / 人物・要素名簿 */}
      <div className={`grid grid-cols-2 border-b text-xs font-semibold ${borderCls}`}>
        <button
          type="button"
          onClick={() => setActiveTab('boards')}
          className={`flex items-center justify-center gap-1.5 py-2 transition border-b-2 ${
            activeTab === 'boards'
              ? 'border-indigo-500 text-indigo-500'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <MapIcon className="h-3.5 w-3.5" />
          マップ ({project.boards.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('roster')}
          className={`flex items-center justify-center gap-1.5 py-2 transition border-b-2 ${
            activeTab === 'roster'
              ? 'border-indigo-500 text-indigo-500'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          名簿 ({project.entities.length})
        </button>
      </div>

      {/* ===== タブ1：エコマップ（ボード）一覧 ===== */}
      {activeTab === 'boards' ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-semibold text-slate-400">
              時期・勢力・ルート別マップ
            </span>
            <button
              type="button"
              onClick={() => setShowAddBoard((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 transition"
            >
              <Plus className="h-3 w-3" />
              新規マップ
            </button>
          </div>

          {showAddBoard && (
            <div
              className={`rounded-xl border p-2.5 space-y-2 text-xs ${
                isLight
                  ? 'border-slate-200 bg-slate-50'
                  : 'border-slate-700 bg-slate-950/80'
              }`}
            >
              <input
                type="text"
                placeholder="マップ名（例: 第2部・決戦前相関図）"
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                className={`w-full rounded border px-2 py-1 text-xs outline-none ${inputCls}`}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  placeholder="分類（例: 勢力別）"
                  value={newBoardCat}
                  onChange={(e) => setNewBoardCat(e.target.value)}
                  className={`rounded border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                />
                <input
                  type="text"
                  placeholder={project.eraLabel}
                  value={newBoardEra}
                  onChange={(e) => setNewBoardEra(e.target.value)}
                  className={`rounded border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewBoardColor(c)}
                      style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                      className={`h-4 w-4 rounded-full transition ${
                        newBoardColor === c
                          ? 'ring-2 ring-white scale-110'
                          : 'opacity-65 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!newBoardName.trim()) return;
                    addBoard({
                      name: newBoardName,
                      category: newBoardCat,
                      eraOrScope: newBoardEra,
                      color: newBoardColor,
                    });
                    setNewBoardName('');
                    setNewBoardEra('');
                    setShowAddBoard(false);
                  }}
                  className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                >
                  作成
                </button>
              </div>
            </div>
          )}

          {groupedBoards.map((grp) => (
            <div key={grp.category} className="space-y-1.5">
              <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {grp.category}
              </div>
              {grp.items.map((b) => {
                const isActive = b.id === project.activeBoardId;
                const dotHex = ACCENT_COLORS[b.color]?.hex ?? '#6366f1';
                const cardCount = b.nodes.filter((n) => n.data.kind !== 'group').length;
                return (
                  <div
                    key={b.id}
                    onClick={() => setActiveBoard(b.id)}
                    className={`group rounded-xl border p-2.5 cursor-pointer transition ${
                      isActive
                        ? isLight
                          ? 'border-indigo-400 bg-indigo-50/90 shadow-sm'
                          : 'border-indigo-500/70 bg-indigo-950/50 shadow'
                        : isLight
                        ? 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        : 'border-slate-800 bg-slate-950/40 hover:border-slate-700 hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: dotHex }}
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold">
                            {b.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                            {b.eraOrScope && (
                              <span className="truncate">{b.eraOrScope}</span>
                            )}
                            <span>
                              {cardCount}要素・{b.edges.length}関係
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveBoardOrder(b.id, 'up');
                          }}
                          title="上へ"
                          className="rounded p-0.5 text-slate-400 hover:text-indigo-400"
                        >
                          <ChevronUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveBoardOrder(b.id, 'down');
                          }}
                          title="下へ"
                          className="rounded p-0.5 text-slate-400 hover:text-indigo-400"
                        >
                          <ChevronDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateBoard(b.id);
                          }}
                          title="このマップを複製（時期変化用など）"
                          className="rounded p-0.5 text-slate-400 hover:text-emerald-400"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        {project.boards.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm(`マップ「${b.name}」を削除しますか？`)) {
                                deleteBoard(b.id);
                              }
                            }}
                            title="削除"
                            className="rounded p-0.5 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        /* ===== タブ2：プロジェクト共通キャラクター・要素名簿 ===== */
        <div className="flex flex-1 flex-col overflow-hidden p-3 space-y-2.5">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              placeholder="名前・所属・役割で絞り込み..."
              className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
            />
            <button
              type="button"
              onClick={() => addNodeWithNewEntity('character')}
              title="新規キャラクターを登録してマップに配置"
              className="shrink-0 rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-500 transition"
            >
              <UserPlus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-medium">
              <input
                type="checkbox"
                checked={unplacedOnly}
                onChange={(e) => setUnplacedOnly(e.target.checked)}
              />
              <span>未配置のみ表示</span>
            </label>
            <span className="text-[10px] text-slate-400">
              {filteredEntities.length} / {project.entities.length}件
            </span>
          </div>

          <p className="text-[10.5px] leading-snug text-slate-400">
            クリックで配置／フォーカス、キャンバスへドラッグ＆ドロップで好きな位置に配置できます。
          </p>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
            {filteredEntities.map((entity) => {
              const isPlaced = placedEntityIds.has(entity.id);
              const colorHex = ACCENT_COLORS[entity.color]?.hex ?? '#6366f1';
              const kindMeta = ECO_NODE_KIND_META[entity.kind];
              return (
                <div
                  key={entity.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      'application/bondweaver-entity-id',
                      entity.id
                    );
                    e.dataTransfer.effectAllowed = 'copyMove';
                  }}
                  onClick={() => placeEntityOnActiveBoard(entity.id)}
                  className={`group flex items-center gap-2 rounded-xl border p-2 cursor-grab active:cursor-grabbing transition ${
                    isLight
                      ? 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40'
                      : 'border-slate-800 bg-slate-950/50 hover:border-indigo-500/50 hover:bg-slate-800/60'
                  }`}
                >
                  <div
                    style={{ borderColor: colorHex }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-slate-800/40 text-sm font-bold"
                  >
                    {entity.avatarDataUrl ? (
                      <img
                        src={entity.avatarDataUrl}
                        alt={entity.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      entity.avatarEmoji || entity.name[0] || '?'
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-xs font-bold">
                        {entity.name}
                      </span>
                      {isPlaced && (
                        <CheckCircle2
                          className="h-3 w-3 shrink-0 text-emerald-500"
                          aria-label="現在のマップに配置済み"
                        />
                      )}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">
                      {kindMeta.shortLabel}
                      {formatEntityAffiliations(entity, '・')
                        ? ` ・ ${formatEntityAffiliations(entity, '・')}`
                        : ''}
                      {entity.role ? ` / ${entity.role}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <span
                      title={isPlaced ? 'マップ上でフォーカス' : '現在のマップへ配置'}
                      className="rounded p-1 text-slate-400 group-hover:text-indigo-400"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          confirm(
                            `「${entity.name}」を名簿および全マップから完全に削除しますか？`
                          )
                        ) {
                          deleteEntity(entity.id);
                        }
                      }}
                      title="名簿から完全削除"
                      className="rounded p-1 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-rose-400 transition"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 新規プロジェクト作成モーダル */}
      {showNewProjModal && (
        <div
          data-modal-open="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl space-y-4">
            <h3 className="text-base font-bold">新規エコマッププロジェクト</h3>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                プロジェクト名
              </label>
              <input
                type="text"
                autoFocus
                placeholder="例: 新作RPG キャラクター相関図"
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                用途プリセット（軸ラベル・カスタム項目を自動設定）
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(Object.keys(ECO_PRESET_META) as EcoProjectPreset[]).map(
                  (key) => {
                    const meta = ECO_PRESET_META[key];
                    const active = newProjPreset === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setNewProjPreset(key)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          active
                            ? 'border-indigo-500 bg-indigo-500/15'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-bold text-white">
                          {meta.label}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {meta.description}
                        </div>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowNewProjModal(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  createProject(newProjName || '新規エコマップ', newProjPreset);
                  setNewProjName('');
                  setShowNewProjModal(false);
                }}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                作成する
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
