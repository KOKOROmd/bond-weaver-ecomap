import React, { useMemo, useState } from 'react';
import {
  BoxSelect,
  Layers,
  Link2,
  Maximize2,
  Minimize2,
  Plus,
  Shield,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import {
  getEntityAffiliations,
  getNodeLinkedGroupIds,
} from '../../utils/affiliations';
import {
  ACCENT_COLORS,
  ECO_NODE_KIND_META,
  GENOGRAM_EDGE_STYLE_META,
  GENOGRAM_GENDER_META,
  GENOGRAM_GENERATION_OPTIONS,
  RELATION_TYPE_META,
  UI_THEMES,
} from '../../utils/colors';
import type {
  AccentColor,
  AppEcoEdge,
  AppEcoNode,
  EcoNodeKind,
  EnergyFlowDirection,
  GenogramEdgeStyle,
  GenogramGender,
  RelationCurveStyle,
  RelationDirection,
  RelationType,
} from '../../types/ecomap';

interface BulkEditInspectorProps {
  selectedNodes: AppEcoNode[];
  selectedEdges: AppEcoEdge[];
  onOpenCustomFields: () => void;
}

const RELATION_QUICK_LABELS = [
  '親友・相棒',
  '師弟',
  '家族・血縁',
  '恋人・好意',
  '片想い',
  'ライバル',
  '敵対・警戒',
  '主従・上司',
  '秘密の協力',
  '支援・相談',
];

export const BulkEditInspector: React.FC<BulkEditInspectorProps> = ({
  selectedNodes,
  selectedEdges,
  onOpenCustomFields,
}) => {
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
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

  const clearSelection = useEcoMapStore((s) => s.clearSelection);
  const setSelectedNodeId = useEcoMapStore((s) => s.setSelectedNodeId);
  const groupSelectedNodes = useEcoMapStore((s) => s.groupSelectedNodes);
  const deleteMultipleNodes = useEcoMapStore((s) => s.deleteMultipleNodes);
  const updateMultipleNodesColor = useEcoMapStore(
    (s) => s.updateMultipleNodesColor
  );
  const updateMultipleNodesEntityPatch = useEcoMapStore(
    (s) => s.updateMultipleNodesEntityPatch
  );
  const updateMultipleNodesAffiliations = useEcoMapStore(
    (s) => s.updateMultipleNodesAffiliations
  );
  const updateMultipleNodesTags = useEcoMapStore(
    (s) => s.updateMultipleNodesTags
  );
  const updateMultipleNodesDataPatch = useEcoMapStore(
    (s) => s.updateMultipleNodesDataPatch
  );
  const updateMultipleNodesGroupLink = useEcoMapStore(
    (s) => s.updateMultipleNodesGroupLink
  );
  const updateMultipleNodesCustomField = useEcoMapStore(
    (s) => s.updateMultipleNodesCustomField
  );
  const updateMultipleEdgesData = useEcoMapStore(
    (s) => s.updateMultipleEdgesData
  );
  const deleteMultipleEdges = useEcoMapStore((s) => s.deleteMultipleEdges);

  const isEdgesOnlyMode = selectedNodes.length < 2 && selectedEdges.length >= 2;
  const [activeTab, setActiveTab] = useState<'nodes' | 'edges'>(
    isEdgesOnlyMode ? 'edges' : 'nodes'
  );
  const [edgeScope, setEdgeScope] = useState<'internal' | 'connected'>('internal');

  // ノード一括入力ステート
  const [bulkAffiliation, setBulkAffiliation] = useState('');
  const [bulkRole, setBulkRole] = useState('');
  const [bulkTag, setBulkTag] = useState('');
  const [bulkStatusNote, setBulkStatusNote] = useState('');
  const [bulkLinkedBoardId, setBulkLinkedBoardId] = useState('');
  const [customDrafts, setCustomDrafts] = useState<Record<string, string>>({});

  // エッジ一括入力ステート
  const [bulkEdgeLabel, setBulkEdgeLabel] = useState('');
  const [bulkEdgeReverseLabel, setBulkEdgeReverseLabel] = useState('');

  const entityMap = useMemo(
    () => new Map(project.entities.map((e) => [e.id, e])),
    [project.entities]
  );

  const selectedNodeIds = useMemo(
    () => selectedNodes.map((n) => n.id),
    [selectedNodes]
  );
  const selectedNodeIdSet = useMemo(
    () => new Set(selectedNodeIds),
    [selectedNodeIds]
  );

  const selectedEntities = useMemo(
    () =>
      selectedNodes
        .map((n) => (n.data.entityId ? entityMap.get(n.data.entityId) : undefined))
        .filter((e): e is NonNullable<typeof e> => Boolean(e)),
    [selectedNodes, entityMap]
  );

  const internalEdges = useMemo(
    () =>
      board.edges.filter(
        (e) => selectedNodeIdSet.has(e.source) && selectedNodeIdSet.has(e.target)
      ),
    [board.edges, selectedNodeIdSet]
  );

  const connectedEdges = useMemo(
    () =>
      board.edges.filter(
        (e) => selectedNodeIdSet.has(e.source) || selectedNodeIdSet.has(e.target)
      ),
    [board.edges, selectedNodeIdSet]
  );

  const targetEdges = useMemo(() => {
    if (isEdgesOnlyMode) return selectedEdges;
    return edgeScope === 'internal' ? internalEdges : connectedEdges;
  }, [isEdgesOnlyMode, selectedEdges, edgeScope, internalEdges, connectedEdges]);

  const targetEdgeIds = useMemo(
    () => targetEdges.map((e) => e.id),
    [targetEdges]
  );

  const boardGroupNodes = useMemo(
    () => board.nodes.filter((n) => n.data.kind === 'group'),
    [board.nodes]
  );

  const affiliationSuggestions = useMemo(() => {
    const s = new Set<string>();
    for (const e of project.entities) {
      for (const aff of getEntityAffiliations(e)) {
        s.add(aff);
      }
    }
    for (const n of board.nodes) {
      if (n.data.kind === 'group') {
        const tag = n.data.affiliationTag?.trim();
        if (tag) s.add(tag);
      }
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'ja'));
  }, [project.entities, board.nodes]);

  const existingTagsInSelection = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ent of selectedEntities) {
      for (const t of ent.tags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [selectedEntities]);

  const commonKind = useMemo(() => {
    if (selectedNodes.length === 0) return null;
    const first = selectedNodes[0].data.kind;
    return selectedNodes.every((n) => n.data.kind === first) ? first : null;
  }, [selectedNodes]);

  const commonColor = useMemo(() => {
    if (selectedNodes.length === 0) return null;
    const getColor = (n: AppEcoNode) => {
      const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
      return ent?.color ?? n.data.color ?? 'indigo';
    };
    const first = getColor(selectedNodes[0]);
    return selectedNodes.every((n) => getColor(n) === first) ? first : null;
  }, [selectedNodes, entityMap]);

  const hasCharacterSelected = useMemo(
    () => selectedNodes.some((n) => n.data.kind === 'character'),
    [selectedNodes]
  );

  const panelClass = `${palette.panelBorderClass} ${palette.panelBgClass}`;
  const borderCls = palette.panelBorderClass;
  const inputCls = isLight
    ? 'border-slate-300 bg-white/80 text-slate-800 focus:border-indigo-500'
    : 'border-slate-700 bg-slate-950 text-slate-100 focus:border-indigo-400';
  const subCardCls = isLight
    ? 'border-slate-200/90 bg-white/60'
    : 'border-slate-800 bg-slate-950/60';
  const activeIndigoBtnCls = isLight
    ? 'border-indigo-500 bg-indigo-100 text-indigo-800'
    : 'border-indigo-500 bg-indigo-500/20 text-indigo-200';
  const activeAmberBtnCls = isLight
    ? 'border-amber-500 bg-amber-100 text-amber-900'
    : 'border-amber-400 bg-amber-500/20 text-amber-300';
  const accentIndigoText = isLight ? 'text-indigo-700' : 'text-indigo-400';
  const accentAmberText = isLight ? 'text-amber-700' : 'text-amber-400';

  const getNodeLabel = (node: AppEcoNode) => {
    const ent = node.data.entityId ? entityMap.get(node.data.entityId) : undefined;
    return ent?.name ?? node.data.title ?? '（無題）';
  };

  const currentTab: 'nodes' | 'edges' = isEdgesOnlyMode ? 'edges' : activeTab;

  return (
    <aside
      className={`flex h-full w-80 shrink-0 flex-col border-l transition-colors ${panelClass}`}
    >
      {/* ヘッダー */}
      <div
        className={`flex items-center justify-between border-b px-4 py-3 ${borderCls}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <BoxSelect className="h-4 w-4 text-indigo-400 shrink-0" />
          <span className="truncate text-sm font-bold">
            {isEdgesOnlyMode
              ? `関係線の一括設定 (${selectedEdges.length}本)`
              : `選択中の一括設定 (${selectedNodes.length}件)`}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={clearSelection}
            title="選択を解除 (Esc)"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-700/40 transition"
          >
            <X className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              isEdgesOnlyMode
                ? deleteMultipleEdges(selectedEdges.map((e) => e.id))
                : deleteMultipleNodes(selectedNodeIds)
            }
            title={
              isEdgesOnlyMode
                ? '選択中の関係線を一括削除'
                : '選択中のノードをこのマップから一括削除'
            }
            className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15 transition"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* タブ切替（ノード複数選択時） */}
      {!isEdgesOnlyMode && (
        <div className={`grid grid-cols-2 border-b text-[11.5px] font-bold ${borderCls}`}>
          <button
            type="button"
            onClick={() => setActiveTab('nodes')}
            className={`py-2 transition border-b-2 ${
              currentTab === 'nodes'
                ? `border-indigo-500 ${accentIndigoText}`
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            ノード設定 ({selectedNodes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('edges')}
            className={`py-2 transition border-b-2 ${
              currentTab === 'edges'
                ? `border-indigo-500 ${accentIndigoText}`
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            範囲の関係線 ({internalEdges.length})
          </button>
        </div>
      )}

      {/* 本体 */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {currentTab === 'nodes' ? (
          <>
            {/* 選択中ノード一覧プレビュー */}
            <div className={`rounded-xl border p-2.5 space-y-1.5 ${subCardCls}`}>
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold text-slate-400">
                  選択中の要素（クリックで個別編集へ）
                </span>
                <span className="text-[10px] text-slate-400">
                  Ctrl+Zで一括取消可
                </span>
              </div>
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                {selectedNodes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      clearSelection();
                      setSelectedNodeId(n.id);
                    }}
                    className={`rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium transition truncate max-w-[128px] ${borderCls} hover:border-indigo-400`}
                  >
                    {getNodeLabel(n)}
                  </button>
                ))}
              </div>
            </div>

            {/* 種別の一括変更 */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-400">
                種別を一律変更
              </label>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    'character',
                    'organization',
                    'place',
                    'concept',
                    'note',
                  ] as Exclude<EcoNodeKind, 'group'>[]
                ).map((k) => {
                  const meta = ECO_NODE_KIND_META[k];
                  const active = commonKind === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        updateMultipleNodesEntityPatch(selectedNodeIds, {
                          kind: k,
                        })
                      }
                      className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                        active
                          ? activeIndigoBtnCls
                          : `${borderCls} hover:border-slate-500`
                      }`}
                    >
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* カラーの一括変更 */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-400">
                カラーを一律変更
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    title={`すべてを${ACCENT_COLORS[c].label}に変更`}
                    onClick={() => updateMultipleNodesColor(selectedNodeIds, c)}
                    style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                    className={`h-5 w-5 rounded-full transition ${
                      commonColor === c
                        ? 'ring-2 ring-white scale-110'
                        : 'opacity-70 hover:opacity-100 hover:scale-110'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* 所属 / 陣営の一括変更 */}
            <div className={`rounded-xl border p-3 space-y-2 ${subCardCls}`}>
              <label className="text-[11px] font-bold text-slate-400">
                {project.affiliationLabel}を一律変更
              </label>
              <input
                type="text"
                list="bulk-ecomap-affiliations"
                value={bulkAffiliation}
                onChange={(e) => setBulkAffiliation(e.target.value)}
                placeholder="例: 王立騎士団"
                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
              />
              <datalist id="bulk-ecomap-affiliations">
                {affiliationSuggestions.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  disabled={!bulkAffiliation.trim()}
                  onClick={() => {
                    updateMultipleNodesAffiliations(
                      selectedNodeIds,
                      'add',
                      bulkAffiliation
                    );
                    setBulkAffiliation('');
                  }}
                  className="rounded-lg bg-indigo-600 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 transition"
                >
                  追加
                </button>
                <button
                  type="button"
                  disabled={!bulkAffiliation.trim()}
                  onClick={() => {
                    updateMultipleNodesAffiliations(
                      selectedNodeIds,
                      'replace',
                      bulkAffiliation
                    );
                    setBulkAffiliation('');
                  }}
                  className="rounded-lg bg-sky-600 py-1 text-[11px] font-semibold text-white hover:bg-sky-500 disabled:opacity-40 transition"
                >
                  上書き
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateMultipleNodesAffiliations(selectedNodeIds, 'clear')
                  }
                  className={`rounded-lg border py-1 text-[11px] font-medium text-rose-400 hover:bg-rose-500/15 transition ${borderCls}`}
                >
                  クリア
                </button>
              </div>
            </div>

            {/* 役割 / 職業の一括変更 */}
            <div className={`rounded-xl border p-3 space-y-2 ${subCardCls}`}>
              <label className="text-[11px] font-bold text-slate-400">
                {project.roleLabel}を一律設定
              </label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={bulkRole}
                  onChange={(e) => setBulkRole(e.target.value)}
                  placeholder="例: 騎士団員 / 支援スタッフ"
                  className={`flex-1 rounded-lg border px-2 py-1 text-xs outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    updateMultipleNodesEntityPatch(selectedNodeIds, {
                      role: bulkRole,
                    });
                    setBulkRole('');
                  }}
                  className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 transition"
                >
                  適用
                </button>
              </div>
            </div>

            {/* タグの一括編集 */}
            <div className={`rounded-xl border p-3 space-y-2 ${subCardCls}`}>
              <label className="text-[11px] font-bold text-slate-400">
                タグを一律追加・削除
              </label>
              {existingTagsInSelection.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {existingTagsInSelection.map(([tag, count]) => (
                    <span
                      key={tag}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                        isLight
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-indigo-500/20 text-indigo-300'
                      }`}
                    >
                      #{tag}
                      <span className="opacity-70">({count})</span>
                      <button
                        type="button"
                        title={`選択全員から #${tag} を削除`}
                        onClick={() =>
                          updateMultipleNodesTags(selectedNodeIds, 'remove', tag)
                        }
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-1">
                <input
                  type="text"
                  value={bulkTag}
                  onChange={(e) => setBulkTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && bulkTag.trim()) {
                      e.preventDefault();
                      updateMultipleNodesTags(selectedNodeIds, 'add', bulkTag);
                      setBulkTag('');
                    }
                  }}
                  placeholder="タグ名を入力..."
                  className={`flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  disabled={!bulkTag.trim()}
                  onClick={() => {
                    updateMultipleNodesTags(selectedNodeIds, 'add', bulkTag);
                    setBulkTag('');
                  }}
                  title="全員に追加"
                  className="rounded-lg bg-indigo-600 px-2 py-1 text-white hover:bg-indigo-500 disabled:opacity-40 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 表示・強調の一括設定 */}
            <div className={`rounded-xl border p-3 space-y-2 ${subCardCls}`}>
              <div className="text-[11px] font-bold text-slate-400">
                表示・強調を一律設定
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateMultipleNodesDataPatch(selectedNodeIds, {
                      minimized: true,
                    })
                  }
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition ${borderCls} hover:border-indigo-400`}
                >
                  <Minimize2 className="h-3 w-3 text-sky-400" />
                  すべて最小化
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateMultipleNodesDataPatch(selectedNodeIds, {
                      minimized: false,
                    })
                  }
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition ${borderCls} hover:border-indigo-400`}
                >
                  <Maximize2 className="h-3 w-3 text-sky-400" />
                  すべて展開
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateMultipleNodesDataPatch(selectedNodeIds, {
                      isKeyPerson: true,
                    })
                  }
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition ${borderCls} hover:border-amber-400`}
                >
                  <Shield className="h-3 w-3 text-amber-400" />
                  キーパーソンON
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateMultipleNodesDataPatch(selectedNodeIds, {
                      isKeyPerson: false,
                    })
                  }
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition ${borderCls} hover:border-slate-500`}
                >
                  キーパーソンOFF
                </button>
              </div>
            </div>

            {/* ジェノグラム項目（人物が含まれる場合） */}
            {hasCharacterSelected && (
              <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
                <div className={`text-[11px] font-bold ${accentAmberText}`}>
                  ジェノグラム項目を一律設定
                </div>
                <div className="space-y-1">
                  <label className="text-[10.5px] text-slate-400">世代</label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value === '') return;
                      updateMultipleNodesEntityPatch(selectedNodeIds, {
                        generation: Number(e.target.value),
                      });
                    }}
                    className={`w-full rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                  >
                    <option value="">（世代を選択して一律適用）</option>
                    {GENOGRAM_GENERATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] text-slate-400">
                    性別記号
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    {(Object.keys(GENOGRAM_GENDER_META) as GenogramGender[]).map(
                      (g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() =>
                            updateMultipleNodesEntityPatch(selectedNodeIds, {
                              genogramGender: g,
                            })
                          }
                          className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${borderCls} hover:border-amber-400`}
                        >
                          {GENOGRAM_GENDER_META[g].symbol}{' '}
                          {GENOGRAM_GENDER_META[g].label}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateMultipleNodesEntityPatch(selectedNodeIds, {
                        isDeceased: true,
                      })
                    }
                    className={`rounded-lg border py-1 text-[11px] font-medium transition ${borderCls} hover:border-amber-400`}
                  >
                    故人（✕）ON
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateMultipleNodesEntityPatch(selectedNodeIds, {
                        isDeceased: false,
                      })
                    }
                    className={`rounded-lg border py-1 text-[11px] font-medium transition ${borderCls} hover:border-slate-500`}
                  >
                    故人（✕）OFF
                  </button>
                </div>
              </div>
            )}

            {/* このマップ固有の設定 */}
            <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
              <div className="text-[11px] font-bold text-amber-500">
                このマップ（{board.name}）固有の一括設定
              </div>

              {/* 陣営・グループ枠の一括リンク */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[10.5px] text-slate-400">
                    陣営・エリア枠への一括リンク
                  </label>
                  <button
                    type="button"
                    onClick={() => groupSelectedNodes(selectedNodeIds)}
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                      isLight
                        ? 'bg-sky-100 text-sky-800 hover:bg-sky-600 hover:text-white'
                        : 'bg-sky-600/20 text-sky-300 hover:bg-sky-600 hover:text-white'
                    }`}
                  >
                    <Layers className="h-3 w-3" />
                    新しい枠で囲む
                  </button>
                </div>
                {boardGroupNodes.length === 0 ? (
                  <div className="text-[10.5px] text-slate-500">
                    このマップに陣営・エリア枠がありません。
                  </div>
                ) : (
                  <div className="max-h-32 overflow-y-auto space-y-1">
                    {boardGroupNodes.map((g) => {
                      const linkedCount = selectedNodes.filter((n) =>
                        getNodeLinkedGroupIds(n.data).includes(g.id)
                      ).length;
                      return (
                        <div
                          key={g.id}
                          className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 ${borderCls}`}
                        >
                          <span className="truncate text-[11px] font-medium">
                            {g.data.title || '無題の枠'}{' '}
                            <span className="text-[10px] text-slate-400">
                              ({linkedCount}/{selectedNodes.length})
                            </span>
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                updateMultipleNodesGroupLink(
                                  selectedNodeIds,
                                  g.id,
                                  true
                                )
                              }
                              className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-indigo-500"
                            >
                              リンク
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateMultipleNodesGroupLink(
                                  selectedNodeIds,
                                  g.id,
                                  false
                                )
                              }
                              className={`rounded border px-1.5 py-0.5 text-[10px] ${borderCls} hover:border-rose-400 hover:text-rose-400`}
                            >
                              解除
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 状態・立場メモの一括設定 */}
              <div className="space-y-1">
                <label className="text-[10.5px] text-slate-400">
                  状態・立場メモを一律設定
                </label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={bulkStatusNote}
                    onChange={(e) => setBulkStatusNote(e.target.value)}
                    placeholder="例: 第2章では同行中"
                    className={`flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      updateMultipleNodesDataPatch(selectedNodeIds, {
                        statusNote: bulkStatusNote,
                      });
                      setBulkStatusNote('');
                    }}
                    className="rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                  >
                    適用
                  </button>
                </div>
              </div>

              {/* 別マップリンクの一括設定 */}
              {project.boards.length > 1 && (
                <div className="space-y-1">
                  <label className="text-[10.5px] text-slate-400">
                    関連する別マップリンクを一律設定
                  </label>
                  <div className="flex gap-1">
                    <select
                      value={bulkLinkedBoardId}
                      onChange={(e) => setBulkLinkedBoardId(e.target.value)}
                      className={`flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                    >
                      <option value="">（リンク解除）</option>
                      {project.boards
                        .filter((b) => b.id !== board.id)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        updateMultipleNodesDataPatch(selectedNodeIds, {
                          linkedBoardId: bulkLinkedBoardId || undefined,
                        })
                      }
                      className="rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                    >
                      適用
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* カスタム項目の一括設定 */}
            <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400">
                  カスタム項目を一律設定
                </span>
                <button
                  type="button"
                  onClick={onOpenCustomFields}
                  className={`inline-flex items-center gap-1 text-[11px] ${accentIndigoText} hover:underline`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  項目を編集
                </button>
              </div>
              {project.customFields.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  カスタム項目はまだありません。
                </p>
              ) : (
                project.customFields.map((cf) => (
                  <div key={cf.id} className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-400">
                      {cf.name}
                    </label>
                    {cf.type === 'boolean' ? (
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateMultipleNodesCustomField(
                              selectedNodeIds,
                              cf.id,
                              true
                            )
                          }
                          className={`rounded-lg border py-1 text-[11px] font-semibold transition ${borderCls} hover:border-indigo-400`}
                        >
                          すべて ON
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateMultipleNodesCustomField(
                              selectedNodeIds,
                              cf.id,
                              false
                            )
                          }
                          className={`rounded-lg border py-1 text-[11px] font-semibold transition ${borderCls} hover:border-slate-500`}
                        >
                          すべて OFF
                        </button>
                      </div>
                    ) : cf.type === 'select' ? (
                      <select
                        defaultValue=""
                        onChange={(e) =>
                          updateMultipleNodesCustomField(
                            selectedNodeIds,
                            cf.id,
                            e.target.value
                          )
                        }
                        className={`w-full rounded-lg border px-2 py-1 text-xs outline-none ${inputCls}`}
                      >
                        <option value="">（選択して一律適用 / 空でクリア）</option>
                        {(cf.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="flex gap-1">
                        <input
                          type={cf.type === 'number' ? 'number' : 'text'}
                          value={customDrafts[cf.id] ?? ''}
                          placeholder={cf.placeholder}
                          onChange={(e) =>
                            setCustomDrafts((prev) => ({
                              ...prev,
                              [cf.id]: e.target.value,
                            }))
                          }
                          className={`flex-1 rounded-lg border px-2 py-1 text-xs outline-none ${inputCls}`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const raw = customDrafts[cf.id] ?? '';
                            const val =
                              cf.type === 'number'
                                ? raw === ''
                                  ? ''
                                  : Number(raw)
                                : raw;
                            updateMultipleNodesCustomField(
                              selectedNodeIds,
                              cf.id,
                              val
                            );
                          }}
                          className="rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                        >
                          適用
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          /* ===== 関係線（エッジ）一括設定タブ ===== */
          <>
            {!isEdgesOnlyMode && (
              <div className={`rounded-xl border p-2.5 space-y-2 ${subCardCls}`}>
                <div className="text-[10.5px] font-bold text-slate-400">
                  一括変更する関係線の対象範囲
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setEdgeScope('internal')}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                      edgeScope === 'internal'
                        ? activeIndigoBtnCls
                        : `${borderCls} hover:border-slate-500`
                    }`}
                  >
                    範囲内のみ ({internalEdges.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEdgeScope('connected')}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                      edgeScope === 'connected'
                        ? activeIndigoBtnCls
                        : `${borderCls} hover:border-slate-500`
                    }`}
                  >
                    接続すべて ({connectedEdges.length})
                  </button>
                </div>
              </div>
            )}

            {targetEdges.length === 0 ? (
              <div
                className={`rounded-xl border p-4 text-center text-[11.5px] text-slate-400 ${subCardCls}`}
              >
                <Link2 className="mx-auto mb-1.5 h-5 w-5 opacity-50" />
                対象となる関係線がありません。
              </div>
            ) : (
              <>
                {/* 関係性カテゴリ */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400">
                    関係性タイプを一律変更 ({targetEdges.length}本)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(RELATION_TYPE_META) as RelationType[]).map(
                      (rt) => {
                        const meta = RELATION_TYPE_META[rt];
                        return (
                          <button
                            key={rt}
                            type="button"
                            onClick={() =>
                              updateMultipleEdgesData(targetEdgeIds, {
                                relationType: rt,
                              })
                            }
                            className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition ${borderCls} hover:border-indigo-400`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <span
                                style={{
                                  backgroundColor:
                                    ACCENT_COLORS[meta.defaultColor].hex,
                                }}
                                className="h-2 w-2 rounded-full"
                              />
                              {meta.shortLabel}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* ジェノグラム記号 */}
                <div className={`rounded-xl border p-3 space-y-2 ${subCardCls}`}>
                  <div className={`text-[11px] font-bold ${accentAmberText}`}>
                    ジェノグラム記号を一律適用
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      Object.keys(GENOGRAM_EDGE_STYLE_META) as GenogramEdgeStyle[]
                    ).map((gs) => {
                      const meta = GENOGRAM_EDGE_STYLE_META[gs];
                      return (
                        <button
                          key={gs}
                          type="button"
                          onClick={() => {
                            if (gs === 'none') {
                              updateMultipleEdgesData(targetEdgeIds, {
                                genogramStyle: 'none',
                              });
                              return;
                            }
                            updateMultipleEdgesData(targetEdgeIds, {
                              genogramStyle: gs,
                              direction: meta.defaultDirection,
                              curveStyle: meta.defaultCurveStyle,
                              dashed: meta.defaultDashed,
                              zigzag: false,
                              color: meta.defaultColor,
                            });
                          }}
                          className={`rounded-lg border px-2 py-1 text-left text-[11px] font-semibold transition ${borderCls} hover:border-amber-400`}
                        >
                          {meta.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* エネルギー・支援資源の流れ */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400">
                    エネルギー・支援資源の流れを一律変更
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { v: 'none', l: '表示なし' },
                        { v: 'to_target', l: '資源 →（相手へ）' },
                        { v: 'to_source', l: '← 資源（自分へ）' },
                        { v: 'both', l: '⇄ 相互に流入' },
                      ] as { v: EnergyFlowDirection; l: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() =>
                          updateMultipleEdgesData(targetEdgeIds, {
                            energyFlow: opt.v,
                          })
                        }
                        className={`rounded-lg border px-2 py-1 text-left text-[11px] font-semibold transition ${borderCls} hover:border-indigo-400`}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 向き */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400">
                    関係の向きを一律変更
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { v: 'bidirectional', l: '⇄ 双方向' },
                        { v: 'unidirectional', l: '→ 片方向' },
                        { v: 'asymmetric', l: '⇄ 非対称' },
                        { v: 'undirected', l: '— 矢印なし' },
                      ] as { v: RelationDirection; l: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() =>
                          updateMultipleEdgesData(targetEdgeIds, {
                            direction: opt.v,
                          })
                        }
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${borderCls} hover:border-indigo-400`}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                </div>

                {/* ラベルの一括設定 */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400">
                    関係ラベルを一律設定
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={bulkEdgeLabel}
                      onChange={(e) => setBulkEdgeLabel(e.target.value)}
                      placeholder="例: 仲間 / 敵対"
                      className={`flex-1 rounded-lg border px-2 py-1 text-xs outline-none ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateMultipleEdgesData(targetEdgeIds, {
                          label: bulkEdgeLabel,
                        });
                        setBulkEdgeLabel('');
                      }}
                      className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                    >
                      適用
                    </button>
                  </div>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={bulkEdgeReverseLabel}
                      onChange={(e) => setBulkEdgeReverseLabel(e.target.value)}
                      placeholder="非対称時の逆方向ラベル..."
                      className={`flex-1 rounded-lg border px-2 py-1 text-xs outline-none ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateMultipleEdgesData(targetEdgeIds, {
                          reverseLabel: bulkEdgeReverseLabel,
                        });
                        setBulkEdgeReverseLabel('');
                      }}
                      className="rounded-lg bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-600"
                    >
                      適用
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {RELATION_QUICK_LABELS.map((lbl) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() =>
                          updateMultipleEdgesData(targetEdgeIds, { label: lbl })
                        }
                        className={`rounded-full border px-2 py-0.5 text-[10px] transition ${borderCls} hover:border-indigo-400`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 強度（線の太さ） */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400">
                    関係の強度（線の太さ）を一律変更
                  </label>
                  <div className="flex gap-1">
                    {([1, 2, 3, 4, 5] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          updateMultipleEdgesData(targetEdgeIds, {
                            strength: n,
                          })
                        }
                        className={`flex-1 rounded-lg border py-1 text-xs font-bold transition ${borderCls} hover:border-amber-400 hover:text-amber-400`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 線のスタイル */}
                <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
                  <div className="text-[11px] font-bold text-slate-400">
                    線のスタイルを一律変更
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateMultipleEdgesData(targetEdgeIds, { zigzag: true })
                      }
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1 text-[11px] transition ${borderCls} hover:border-rose-400`}
                    >
                      <Zap className="h-3 w-3 text-rose-400" />
                      ギザギザ ON
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateMultipleEdgesData(targetEdgeIds, { zigzag: false })
                      }
                      className={`rounded-lg border py-1 text-[11px] transition ${borderCls} hover:border-slate-500`}
                    >
                      ギザギザ OFF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateMultipleEdgesData(targetEdgeIds, { dashed: true })
                      }
                      className={`rounded-lg border py-1 text-[11px] transition ${borderCls} hover:border-indigo-400`}
                    >
                      破線 ON
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateMultipleEdgesData(targetEdgeIds, { dashed: false })
                      }
                      className={`rounded-lg border py-1 text-[11px] transition ${borderCls} hover:border-slate-500`}
                    >
                      破線 OFF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateMultipleEdgesData(targetEdgeIds, {
                          animated: true,
                        })
                      }
                      className={`rounded-lg border py-1 text-[11px] transition ${borderCls} hover:border-indigo-400`}
                    >
                      アニメ ON
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateMultipleEdgesData(targetEdgeIds, {
                          animated: false,
                        })
                      }
                      className={`rounded-lg border py-1 text-[11px] transition ${borderCls} hover:border-slate-500`}
                    >
                      アニメ OFF
                    </button>
                  </div>

                  <div className="flex gap-1">
                    {(
                      [
                        { v: 'bezier', l: '曲線' },
                        { v: 'smoothstep', l: '角丸折線' },
                        { v: 'straight', l: '直線' },
                      ] as { v: RelationCurveStyle; l: string }[]
                    ).map((s) => (
                      <button
                        key={s.v}
                        type="button"
                        onClick={() =>
                          updateMultipleEdgesData(targetEdgeIds, {
                            curveStyle: s.v,
                          })
                        }
                        className={`flex-1 rounded border py-1 text-[11px] transition ${borderCls} hover:border-indigo-400`}
                      >
                        {s.l}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        title={`線の色を${ACCENT_COLORS[c].label}に一律変更`}
                        onClick={() =>
                          updateMultipleEdgesData(targetEdgeIds, { color: c })
                        }
                        style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                        className="h-5 w-5 rounded-full opacity-75 hover:opacity-100 hover:scale-110 transition"
                      />
                    ))}
                  </div>
                </div>

                {/* 一括削除 */}
                <button
                  type="button"
                  onClick={() => deleteMultipleEdges(targetEdgeIds)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  対象の関係線（{targetEdges.length}本）を一括削除
                </button>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
