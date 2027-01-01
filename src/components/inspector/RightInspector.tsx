import React, { useMemo, useState } from 'react';
import {
  User,
  Star,
  Copy,
  Trash2,
  SlidersHorizontal,
  Link2,
  Unlink,
  ArrowLeftRight,
  ImagePlus,
  X,
  Plus,
  ExternalLink,
  Layers,
  Info,
  Zap,
  Shield,
} from 'lucide-react';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import { BulkEditInspector } from './BulkEditInspector';
import {
  formatEntityAffiliations,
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
  EcoNodeKind,
  EnergyFlowDirection,
  GenogramEdgeStyle,
  GenogramGender,
  RelationCurveStyle,
  RelationDirection,
  RelationType,
} from '../../types/ecomap';

interface RightInspectorProps {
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

const EMOJI_SUGGESTIONS = [
  '⚔️', '✨', '🛡️', '🌙', '👑', '🔮', '📖', '🎭', '🔥', '❄️',
  '🌿', '🏛️', '🏰', '📍', '☄️', '💎', '👤', '🩺', '🏫', '🏠',
];

/**
 * アップロード画像を 160x160 以下の軽量 JPEG/WebP DataURL に縮小して localStorage 圧迫を防ぐ
 */
function resizeAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('ファイルの読み込みに失敗しました'));
    reader.readAsDataURL(file);
  });
}

export const RightInspector: React.FC<RightInspectorProps> = ({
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

  const selectedNodeId = useEcoMapStore((s) => s.selectedNodeId);
  const selectedEdgeId = useEcoMapStore((s) => s.selectedEdgeId);

  const updateEntity = useEcoMapStore((s) => s.updateEntity);
  const updateNodeData = useEcoMapStore((s) => s.updateNodeData);
  const addFamilyRelative = useEcoMapStore((s) => s.addFamilyRelative);
  const toggleGroupCollapsed = useEcoMapStore((s) => s.toggleGroupCollapsed);
  const toggleNodeGroupLink = useEcoMapStore((s) => s.toggleNodeGroupLink);
  const autoLinkGroupByAffiliation = useEcoMapStore(
    (s) => s.autoLinkGroupByAffiliation
  );
  const captureNodesInsideGroup = useEcoMapStore(
    (s) => s.captureNodesInsideGroup
  );
  const fitGroupToMembers = useEcoMapStore((s) => s.fitGroupToMembers);
  const setFocusNode = useEcoMapStore((s) => s.setFocusNode);
  const createFocusEcoMapBoard = useEcoMapStore(
    (s) => s.createFocusEcoMapBoard
  );
  const duplicateNode = useEcoMapStore((s) => s.duplicateNode);
  const deleteNode = useEcoMapStore((s) => s.deleteNode);
  const connectNodesDirect = useEcoMapStore((s) => s.connectNodesDirect);
  const startConnectFromNode = useEcoMapStore((s) => s.startConnectFromNode);
  const disconnectAllNodeEdges = useEcoMapStore((s) => s.disconnectAllNodeEdges);
  const updateEdgeData = useEcoMapStore((s) => s.updateEdgeData);
  const swapEdgeDirection = useEcoMapStore((s) => s.swapEdgeDirection);
  const deleteEdge = useEcoMapStore((s) => s.deleteEdge);
  const updateBoardMeta = useEcoMapStore((s) => s.updateBoardMeta);
  const updateProjectMeta = useEcoMapStore((s) => s.updateProjectMeta);
  const setSelectedEdgeId = useEcoMapStore((s) => s.setSelectedEdgeId);
  const setSelectedNodeId = useEcoMapStore((s) => s.setSelectedNodeId);
  const setActiveBoard = useEcoMapStore((s) => s.setActiveBoard);

  const [quickTargetNodeId, setQuickTargetNodeId] = useState('');
  const [quickRelType, setQuickRelType] = useState<RelationType>('trust');
  const [quickRelLabel, setQuickRelLabel] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [affiliationInput, setAffiliationInput] = useState('');

  const entityMap = useMemo(
    () => new Map(project.entities.map((e) => [e.id, e])),
    [project.entities]
  );

  const selectedNode = useMemo(
    () => board.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [board.nodes, selectedNodeId]
  );
  const selectedEntity = useMemo(
    () =>
      selectedNode?.data.entityId
        ? entityMap.get(selectedNode.data.entityId) ?? null
        : null,
    [selectedNode, entityMap]
  );

  const selectedEdge = useMemo(
    () => board.edges.find((e) => e.id === selectedEdgeId) ?? null,
    [board.edges, selectedEdgeId]
  );

  const multiSelectedCardNodes = useMemo(
    () => board.nodes.filter((n) => n.selected && n.data.kind !== 'group'),
    [board.nodes]
  );

  const multiSelectedEdges = useMemo(
    () => board.edges.filter((e) => e.selected),
    [board.edges]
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

  const getNodeName = (nodeId: string) => {
    const n = board.nodes.find((x) => x.id === nodeId);
    if (!n) return '不明';
    const e = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
    return e?.name ?? n.data.title ?? '（無題）';
  };

  // ===== 0. 複数選択（範囲選択）時：一括設定パネル =====
  if (multiSelectedCardNodes.length >= 2 || multiSelectedEdges.length >= 2) {
    return (
      <BulkEditInspector
        selectedNodes={multiSelectedCardNodes}
        selectedEdges={multiSelectedEdges}
        onOpenCustomFields={onOpenCustomFields}
      />
    );
  }

  // ===== 1. 関係線（エッジ）選択時 =====
  if (selectedEdge) {
    const d = selectedEdge.data;
    const relType = d?.relationType ?? 'trust';
    const direction = d?.direction ?? 'bidirectional';
    const srcName = getNodeName(selectedEdge.source);
    const tgtName = getNodeName(selectedEdge.target);

    return (
      <aside className={`flex h-full w-80 shrink-0 flex-col border-l transition-colors ${panelClass}`}>
        <div className={`flex items-center justify-between border-b px-4 py-3 ${borderCls}`}>
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-indigo-400" />
            <span className="text-sm font-bold">関係性の設定</span>
          </div>
          <button
            type="button"
            onClick={() => deleteEdge(selectedEdge.id)}
            title="この関係線を削除"
            className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15 transition"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* 接続ペアと向き反転 */}
          <div className={`rounded-xl border p-3 space-y-2 ${subCardCls}`}>
            <div className="flex items-center justify-between font-bold">
              <button
                type="button"
                onClick={() => setSelectedNodeId(selectedEdge.source)}
                className={`truncate ${accentIndigoText} hover:underline`}
              >
                {srcName}
              </button>
              <span className="text-slate-400 shrink-0">
                {direction === 'unidirectional'
                  ? '→'
                  : direction === 'undirected'
                  ? '—'
                  : '⇄'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedNodeId(selectedEdge.target)}
                className={`truncate ${accentIndigoText} hover:underline`}
              >
                {tgtName}
              </button>
            </div>
            <button
              type="button"
              onClick={() => swapEdgeDirection(selectedEdge.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-600/40 py-1 text-[11px] font-medium hover:bg-indigo-500/15 transition"
            >
              <ArrowLeftRight className="h-3 w-3" />
              起点と相手を反転する
            </button>
          </div>

          {/* 関係性カテゴリ */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400">
              関係性タイプ（エコマップ記号）
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(RELATION_TYPE_META) as RelationType[]).map((rt) => {
                const meta = RELATION_TYPE_META[rt];
                const active = relType === rt;
                return (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => updateEdgeData(selectedEdge.id, { relationType: rt })}
                    className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition ${
                      active
                        ? activeIndigoBtnCls
                        : `${borderCls} hover:border-slate-500`
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <span
                        style={{ backgroundColor: ACCENT_COLORS[meta.defaultColor].hex }}
                        className="h-2 w-2 rounded-full"
                      />
                      {meta.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ジェノグラム記号（婚姻・別居・離婚・親子・親密・癒着・断絶） */}
          <div className={`rounded-xl border p-3 space-y-2 ${subCardCls}`}>
            <div className="flex items-center justify-between">
              <label className={`text-[11px] font-bold ${accentAmberText}`}>
                ジェノグラム記号（家族図）
              </label>
              <span className="text-[10px] text-slate-400">
                婚姻 / 離婚 / 親子 / 断絶
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(GENOGRAM_EDGE_STYLE_META) as GenogramEdgeStyle[]).map(
                (gs) => {
                  const meta = GENOGRAM_EDGE_STYLE_META[gs];
                  const active = (d?.genogramStyle ?? 'none') === gs;
                  return (
                    <button
                      key={gs}
                      type="button"
                      onClick={() => {
                        if (gs === 'none') {
                          updateEdgeData(selectedEdge.id, {
                            genogramStyle: 'none',
                          });
                          return;
                        }
                        const currentLabel = (d?.label ?? '').trim();
                        const isPrevAutoLabel = Object.values(
                          GENOGRAM_EDGE_STYLE_META
                        ).some((m) => m.defaultLabel === currentLabel);
                        updateEdgeData(selectedEdge.id, {
                          genogramStyle: gs,
                          direction: meta.defaultDirection,
                          curveStyle: meta.defaultCurveStyle,
                          dashed: meta.defaultDashed,
                          zigzag: false,
                          color: meta.defaultColor,
                          label:
                            !currentLabel || isPrevAutoLabel
                              ? meta.defaultLabel
                              : currentLabel,
                        });
                      }}
                      className={`rounded-lg border px-2 py-1 text-left text-[11px] font-semibold transition ${
                        active
                          ? activeAmberBtnCls
                          : `${borderCls} hover:border-slate-500`
                      }`}
                    >
                      {meta.shortLabel}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Ann Hartman式 エネルギー・資源の流れ矢印 */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400">
              エネルギー・支援資源の流れ（エコマップ記号）
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { v: 'none', l: '表示なし' },
                  { v: 'to_target', l: '資源・支援 →（相手へ）' },
                  { v: 'to_source', l: '← 資源・支援（自分へ）' },
                  { v: 'both', l: '⇄ 相互に支援・流入' },
                ] as { v: EnergyFlowDirection; l: string }[]
              ).map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  onClick={() =>
                    updateEdgeData(selectedEdge.id, { energyFlow: opt.v })
                  }
                  className={`rounded-lg border px-2 py-1 text-left text-[11px] font-semibold transition ${
                    (d?.energyFlow ?? 'none') === opt.v
                      ? activeIndigoBtnCls
                      : `${borderCls} hover:border-slate-500`
                  }`}
                >
                  {opt.l}
                </button>
              ))}
            </div>
          </div>

          {/* 向き */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400">
              関係の向き
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { v: 'bidirectional', l: '⇄ 双方向（同じ）' },
                  { v: 'unidirectional', l: '→ 片方向' },
                  { v: 'asymmetric', l: '⇄ 非対称（別感情）' },
                  { v: 'undirected', l: '— 矢印なし' },
                ] as { v: RelationDirection; l: string }[]
              ).map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  onClick={() =>
                    updateEdgeData(selectedEdge.id, { direction: opt.v })
                  }
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                    direction === opt.v
                      ? activeIndigoBtnCls
                      : `${borderCls} hover:border-slate-500`
                  }`}
                >
                  {opt.l}
                </button>
              ))}
            </div>
          </div>

          {/* ラベル（非対称なら2つ入力） */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-slate-400">
              {direction === 'asymmetric'
                ? `${srcName} → ${tgtName} の感情・関係`
                : '関係ラベル'}
            </label>
            <input
              type="text"
              value={d?.label ?? ''}
              onChange={(e) =>
                updateEdgeData(selectedEdge.id, { label: e.target.value })
              }
              placeholder="例: 信頼している / 師弟 / 片想い"
              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
            />

            {direction === 'asymmetric' && (
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  {tgtName} → {srcName} の感情・関係
                </label>
                <input
                  type="text"
                  value={d?.reverseLabel ?? ''}
                  onChange={(e) =>
                    updateEdgeData(selectedEdge.id, {
                      reverseLabel: e.target.value,
                    })
                  }
                  placeholder="例: 警戒している / 秘密を抱く"
                  className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                />
              </div>
            )}

            <div className="flex flex-wrap gap-1 pt-0.5">
              {RELATION_QUICK_LABELS.map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => updateEdgeData(selectedEdge.id, { label: lbl })}
                  className={`rounded-full border px-2 py-0.5 text-[10px] transition ${borderCls} hover:border-indigo-400`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* 強度（線の太さ） */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-400">
                関係の強度（線の太さ）
              </label>
              <span className="text-xs font-bold text-amber-400">
                {'★'.repeat(d?.strength ?? 3)}
              </span>
            </div>
            <div className="flex gap-1">
              {([1, 2, 3, 4, 5] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateEdgeData(selectedEdge.id, { strength: n })}
                  className={`flex-1 rounded-lg border py-1 text-xs font-bold transition ${
                    (d?.strength ?? 3) === n
                      ? activeAmberBtnCls
                      : `${borderCls}`
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* 線の見た目（ギザギザ / 破線 / アニメ / 曲線種別 / 色） */}
          <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
            <div className="text-[11px] font-bold text-slate-400">線のスタイル</div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(d?.zigzag)}
                  onChange={(e) =>
                    updateEdgeData(selectedEdge.id, { zigzag: e.target.checked })
                  }
                />
                <span className="inline-flex items-center gap-0.5 text-[11px]">
                  <Zap className="h-3 w-3 text-rose-400" />
                  ギザギザ（対立・緊張）
                </span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(d?.dashed)}
                  onChange={(e) =>
                    updateEdgeData(selectedEdge.id, { dashed: e.target.checked })
                  }
                />
                <span className="text-[11px]">破線（希薄・秘密）</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(d?.animated)}
                  onChange={(e) =>
                    updateEdgeData(selectedEdge.id, { animated: e.target.checked })
                  }
                />
                <span className="text-[11px]">流れアニメ</span>
              </label>
            </div>

            {!d?.zigzag && (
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
                      updateEdgeData(selectedEdge.id, { curveStyle: s.v })
                    }
                    className={`flex-1 rounded border py-1 text-[11px] ${
                      (d?.curveStyle ?? 'bezier') === s.v
                        ? activeIndigoBtnCls
                        : `${borderCls}`
                    }`}
                  >
                    {s.l}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5 pt-1">
              {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updateEdgeData(selectedEdge.id, { color: c })}
                  style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                  className={`h-5 w-5 rounded-full transition ${
                    d?.color === c
                      ? 'ring-2 ring-white scale-110'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* 関係の詳細エピソード・背景メモ */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400">
              関係の詳細・エピソードメモ
            </label>
            <textarea
              rows={4}
              value={d?.description ?? ''}
              onChange={(e) =>
                updateEdgeData(selectedEdge.id, { description: e.target.value })
              }
              placeholder="出会いの経緯、過去にあった出来事、今後の変化予定など..."
              className={`w-full rounded-lg border px-2.5 py-2 text-xs outline-none resize-y ${inputCls}`}
            />
          </div>
        </div>
      </aside>
    );
  }

  // ===== 2. グループ枠（group）選択時 =====
  if (selectedNode && selectedNode.data.kind === 'group') {
    const allCardNodes = board.nodes.filter((n) => n.data.kind !== 'group');
    const linkedNodes = allCardNodes.filter((n) =>
      getNodeLinkedGroupIds(n.data).includes(selectedNode.id)
    );

    return (
      <aside className={`flex h-full w-80 shrink-0 flex-col border-l transition-colors ${panelClass}`}>
        <div className={`flex items-center justify-between border-b px-4 py-3 ${borderCls}`}>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-sky-400" />
            <span className="text-sm font-bold">陣営・グループ枠設定</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => duplicateNode(selectedNode.id)}
              title="枠を複製"
              className="rounded p-1.5 text-slate-400 hover:bg-slate-700/40"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => deleteNode(selectedNode.id)}
              title="枠を削除"
              className="rounded p-1.5 text-rose-400 hover:bg-rose-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400">枠タイトル</label>
            <input
              type="text"
              value={selectedNode.data.title ?? ''}
              onChange={(e) =>
                updateNodeData(selectedNode.id, { title: e.target.value })
              }
              className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400">サブタイトル・説明</label>
            <input
              type="text"
              value={selectedNode.data.groupSubtitle ?? ''}
              onChange={(e) =>
                updateNodeData(selectedNode.id, { groupSubtitle: e.target.value })
              }
              className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400">
              {project.affiliationLabel}バッジ（自動リンクの基準）
            </label>
            <input
              type="text"
              list="ecomap-affiliations"
              value={selectedNode.data.affiliationTag ?? ''}
              onChange={(e) =>
                updateNodeData(selectedNode.id, { affiliationTag: e.target.value })
              }
              placeholder="例: 王立騎士団"
              className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}
            />
            <datalist id="ecomap-affiliations">
              {affiliationSuggestions.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>

          {/* 枠の形状（四角 / 円形・同居世帯枠）＆ 折りたたみ */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400">
              枠の形状・折りたたみ（世帯枠 / 集約表示）
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateNodeData(selectedNode.id, { groupShape: 'rect' })
                }
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                  (selectedNode.data.groupShape ?? 'rect') === 'rect'
                    ? activeIndigoBtnCls
                    : `${borderCls} hover:border-slate-500`
                }`}
              >
                四角（陣営・エリア）
              </button>
              <button
                type="button"
                onClick={() =>
                  updateNodeData(selectedNode.id, { groupShape: 'circle' })
                }
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                  selectedNode.data.groupShape === 'circle'
                    ? activeAmberBtnCls
                    : `${borderCls} hover:border-slate-500`
                }`}
              >
                円形（同居世帯枠）
              </button>
            </div>
            <button
              type="button"
              onClick={() => toggleGroupCollapsed(selectedNode.id)}
              className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                selectedNode.data.groupCollapsed
                  ? activeAmberBtnCls
                  : `${borderCls} hover:border-indigo-400`
              }`}
            >
              {selectedNode.data.groupCollapsed
                ? '折りたたみを展開する'
                : '枠を折りたたんで集約エッジ表示にする'}
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400">枠カラー</label>
            <div className="flex items-center gap-1.5">
              {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updateNodeData(selectedNode.id, { color: c })}
                  style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                  className={`h-5 w-5 rounded-full transition ${
                    selectedNode.data.color === c
                      ? 'ring-2 ring-white scale-110'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* 枠とノードのリンク管理パネル */}
          <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold ${accentIndigoText}`}>
                リンク済みノード ({linkedNodes.length}件)
              </span>
              {linkedNodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => fitGroupToMembers(selectedNode.id)}
                  className={`rounded px-2 py-0.5 text-[10.5px] font-semibold transition ${
                    isLight
                      ? 'bg-indigo-100 text-indigo-800 hover:bg-indigo-600 hover:text-white'
                      : 'bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600 hover:text-white'
                  }`}
                >
                  枠を自動フィット
                </button>
              )}
            </div>

            <p className="text-[10.5px] leading-snug text-slate-400">
              リンクしたノードは、枠のドラッグ移動や自動整列（放射・円形・陣営別）を行っても一緒にまとまって動き、枠が崩れません。1人の人物を複数の枠に同時リンクすることもできます。
            </p>

            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => autoLinkGroupByAffiliation(selectedNode.id)}
                className="w-full rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500 transition"
              >
                同じ{project.affiliationLabel.split('/')[0]}のノードを一括リンク
              </button>
              <button
                type="button"
                onClick={() => captureNodesInsideGroup(selectedNode.id)}
                className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${borderCls} hover:border-indigo-400`}
              >
                現在この枠の中にあるノードを取り込む
              </button>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1 pt-1">
              {allCardNodes.map((n) => {
                const nodeGroupIds = getNodeLinkedGroupIds(n.data);
                const isLinked = nodeGroupIds.includes(selectedNode.id);
                const ent = n.data.entityId
                  ? entityMap.get(n.data.entityId)
                  : undefined;
                const otherGroups = nodeGroupIds
                  .filter((gid) => gid !== selectedNode.id)
                  .map((gid) => board.nodes.find((g) => g.id === gid))
                  .filter((g): g is NonNullable<typeof g> => Boolean(g));
                return (
                  <label
                    key={n.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 cursor-pointer transition ${
                      isLinked
                        ? 'border-indigo-500/60 bg-indigo-500/10'
                        : `${borderCls} hover:border-slate-500`
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isLinked}
                        onChange={(e) =>
                          toggleNodeGroupLink(
                            n.id,
                            selectedNode.id,
                            e.target.checked
                          )
                        }
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-semibold">
                          {ent?.name ?? n.data.title ?? '（無題）'}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {formatEntityAffiliations(ent, '・') || '所属なし'}
                          {otherGroups.length > 0
                            ? `（他枠: ${otherGroups
                                .map((g) => g.data.title || '無題')
                                .join(', ')}）`
                            : ''}
                        </div>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // ===== 3. キャラクター・組織・要素ノード選択時 =====
  if (selectedNode && selectedEntity) {
    const relatedEdges = board.edges.filter(
      (e) => e.source === selectedNode.id || e.target === selectedNode.id
    );
    const otherNodes = board.nodes.filter(
      (n) => n.id !== selectedNode.id && n.data.kind !== 'group'
    );

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await resizeAvatarFile(file);
        updateEntity(selectedEntity.id, { avatarDataUrl: dataUrl });
      } catch (err) {
        alert(err instanceof Error ? err.message : '画像の処理に失敗しました');
      }
      e.target.value = '';
    };

    const handleAddTag = () => {
      const clean = tagInput.trim().replace(/^#/, '');
      if (!clean) return;
      if (!selectedEntity.tags.includes(clean)) {
        updateEntity(selectedEntity.id, {
          tags: [...selectedEntity.tags, clean],
        });
      }
      setTagInput('');
    };

    const currentAffiliations = getEntityAffiliations(selectedEntity);
    const availableAffiliationChoices = affiliationSuggestions.filter(
      (a) => !currentAffiliations.includes(a)
    );
    const handleAddAffiliation = (raw?: string) => {
      const value = (raw ?? affiliationInput).trim();
      if (!value) return;
      if (!currentAffiliations.includes(value)) {
        updateEntity(selectedEntity.id, {
          affiliations: [...currentAffiliations, value],
        });
      }
      if (raw === undefined) {
        setAffiliationInput('');
      }
    };
    const handleRemoveAffiliation = (target: string) => {
      updateEntity(selectedEntity.id, {
        affiliations: currentAffiliations.filter((a) => a !== target),
      });
    };

    const boardGroupNodes = board.nodes.filter((n) => n.data.kind === 'group');
    const selectedNodeGroupIds = getNodeLinkedGroupIds(selectedNode.data);

    return (
      <aside className={`flex h-full w-80 shrink-0 flex-col border-l transition-colors ${panelClass}`}>
        <div className={`flex items-center justify-between border-b px-4 py-3 ${borderCls}`}>
          <div className="flex items-center gap-2 min-w-0">
            <User className="h-4 w-4 text-indigo-400 shrink-0" />
            <span className="truncate text-sm font-bold">キャラクター・要素設定</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setFocusNode(selectedNode.id)}
              title="この人物をエコマップの中心（放射整列の起点）に設定"
              className={`rounded p-1.5 transition ${
                selectedNode.data.isFocus
                  ? 'bg-amber-500/20 text-amber-400'
                  : 'text-slate-400 hover:bg-slate-700/40'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  selectedNode.data.isFocus ? 'fill-amber-400' : ''
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => duplicateNode(selectedNode.id)}
              title="複製して新規作成"
              className="rounded p-1.5 text-slate-400 hover:bg-slate-700/40"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => deleteNode(selectedNode.id)}
              title="このマップから取り外す（名簿には残ります）"
              className="rounded p-1.5 text-rose-400 hover:bg-rose-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* 中心人物エコマップ操作 */}
          <div
            className={`rounded-xl border p-2.5 space-y-1.5 ${
              selectedNode.data.isFocus
                ? isLight
                  ? 'border-amber-300 bg-amber-50/80'
                  : 'border-amber-500/40 bg-amber-500/10'
                : subCardCls
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${accentAmberText}`}>
                <Star
                  className={`h-3 w-3 ${
                    selectedNode.data.isFocus ? 'fill-amber-400' : ''
                  }`}
                />
                {selectedNode.data.isFocus
                  ? 'このマップの中心人物'
                  : '中心人物エコマップ'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setFocusNode(selectedNode.id, true)}
                className="rounded-lg bg-amber-500/90 px-2 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 transition"
              >
                中央に放射配置
              </button>
              <button
                type="button"
                onClick={() =>
                  createFocusEcoMapBoard({
                    centerEntityId: selectedEntity.id,
                    includeRelated: true,
                  })
                }
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${borderCls} hover:border-indigo-400`}
              >
                専用マップ作成
              </button>
            </div>
          </div>

          {/* アバター画像・絵文字・カラー */}
          <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
            <div className="flex items-center gap-3">
              <div
                style={{ borderColor: ACCENT_COLORS[selectedEntity.color]?.hex }}
                className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-slate-800/50 text-2xl font-bold"
              >
                {selectedEntity.avatarDataUrl ? (
                  <img
                    src={selectedEntity.avatarDataUrl}
                    alt={selectedEntity.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  selectedEntity.avatarEmoji || selectedEntity.name[0] || '?'
                )}
              </div>

              <div className="flex-1 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 transition">
                    <ImagePlus className="h-3 w-3" />
                    画像設定
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                  {selectedEntity.avatarDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        updateEntity(selectedEntity.id, { avatarDataUrl: undefined })
                      }
                      className="rounded-lg border border-rose-500/40 px-2 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10"
                    >
                      解除
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {EMOJI_SUGGESTIONS.slice(0, 10).map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() =>
                        updateEntity(selectedEntity.id, {
                          avatarEmoji: em,
                          avatarDataUrl: undefined,
                        })
                      }
                      className="rounded px-1 py-0.5 text-xs hover:bg-indigo-500/20"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 種別とアクセントカラー */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <select
                value={selectedEntity.kind}
                onChange={(e) => {
                  const nextKind = e.target.value as Exclude<EcoNodeKind, 'group'>;
                  updateEntity(selectedEntity.id, { kind: nextKind });
                  updateNodeData(selectedNode.id, { kind: nextKind });
                }}
                className={`rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
              >
                {(
                  ['character', 'organization', 'place', 'concept', 'note'] as Exclude<
                    EcoNodeKind,
                    'group'
                  >[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {ECO_NODE_KIND_META[k].label}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1">
                {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateEntity(selectedEntity.id, { color: c })}
                    style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                    className={`h-4 w-4 rounded-full transition ${
                      selectedEntity.color === c
                        ? 'ring-2 ring-white scale-110'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* 基本プロフィール（プロジェクト共通マスターに自動同期） */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">名前 / 名称</label>
                <input
                  type="text"
                  value={selectedEntity.name}
                  onChange={(e) =>
                    updateEntity(selectedEntity.id, { name: e.target.value })
                  }
                  className={`w-full rounded-lg border px-2.5 py-1.5 font-semibold outline-none ${inputCls}`}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  ふりがな / 英語名 / 通称
                </label>
                <input
                  type="text"
                  value={selectedEntity.ruby}
                  onChange={(e) =>
                    updateEntity(selectedEntity.id, { ruby: e.target.value })
                  }
                  placeholder="例: Ren Arclight / レン"
                  className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}
                />
              </div>
            </div>

            {/* 複数所属 / 陣営管理 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-400">
                  {project.affiliationLabel}（複数所属可）
                </label>
                {currentAffiliations.length > 0 && (
                  <span className="text-[10px] text-slate-400">
                    {currentAffiliations.length}件
                  </span>
                )}
              </div>

              {currentAffiliations.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {currentAffiliations.map((aff) => (
                    <span
                      key={aff}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${
                        isLight
                          ? 'border-sky-300 bg-sky-50 text-sky-800'
                          : 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                      }`}
                    >
                      <Shield className="h-2.5 w-2.5 shrink-0" />
                      <span>{aff}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAffiliation(aff)}
                        title={`「${aff}」から外す`}
                        className="rounded-full p-0.5 hover:bg-black/15"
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
                  list="ecomap-affiliations"
                  value={affiliationInput}
                  onChange={(e) => setAffiliationInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddAffiliation();
                    }
                  }}
                  placeholder="陣営・所属を追加してEnter（例: 王立騎士団）"
                  className={`flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => handleAddAffiliation()}
                  title="所属・陣営を追加"
                  className="rounded-lg bg-slate-700 px-2 py-1 text-white hover:bg-indigo-600 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <datalist id="ecomap-affiliations">
                {affiliationSuggestions.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>

              {availableAffiliationChoices.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <span className="text-[10px] text-slate-400">候補:</span>
                  {availableAffiliationChoices.slice(0, 8).map((aff) => (
                    <button
                      key={aff}
                      type="button"
                      onClick={() => handleAddAffiliation(aff)}
                      className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] transition ${borderCls} hover:border-sky-400 hover:text-sky-400`}
                    >
                      <Plus className="h-2.5 w-2.5" />
                      {aff}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                {project.roleLabel}
              </label>
              <input
                type="text"
                value={selectedEntity.role}
                onChange={(e) =>
                  updateEntity(selectedEntity.id, { role: e.target.value })
                }
                placeholder="例: 主人公 / 副長"
                className={`w-full rounded-lg border px-2 py-1.5 outline-none ${inputCls}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  年齢 / 種族 / 規模
                </label>
                <input
                  type="text"
                  value={selectedEntity.ageOrSpec}
                  onChange={(e) =>
                    updateEntity(selectedEntity.id, { ageOrSpec: e.target.value })
                  }
                  placeholder="例: 18歳 / 人間"
                  className={`w-full rounded-lg border px-2 py-1.5 outline-none ${inputCls}`}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400">
                  性別 / 属性 / 分類
                </label>
                <input
                  type="text"
                  value={selectedEntity.genderOrType}
                  onChange={(e) =>
                    updateEntity(selectedEntity.id, { genderOrType: e.target.value })
                  }
                  placeholder="例: 女性 / 公的機関"
                  className={`w-full rounded-lg border px-2 py-1.5 outline-none ${inputCls}`}
                />
              </div>
            </div>

            {/* ジェノグラム（家族図）設定 */}
            {selectedEntity.kind === 'character' && (
              <div className={`rounded-xl border p-2.5 space-y-2 ${subCardCls}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-bold ${accentAmberText}`}>
                    ジェノグラム設定（家族図記号）
                  </span>
                  <span className="text-[10px] text-slate-400">
                    中心・KPで二重枠
                  </span>
                </div>

                {/* FamilyEcho式 ワンクリック家族追加 */}
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold text-slate-400">
                    ワンクリック家族追加（世代＆線を自動設定）
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => addFamilyRelative(selectedNode.id, 'parent')}
                      className={`rounded-lg border py-1 text-[10.5px] font-semibold transition ${borderCls} hover:border-amber-400 hover:text-amber-500`}
                    >
                      + 親を追加
                    </button>
                    <button
                      type="button"
                      onClick={() => addFamilyRelative(selectedNode.id, 'spouse')}
                      className={`rounded-lg border py-1 text-[10.5px] font-semibold transition ${borderCls} hover:border-rose-400 hover:text-rose-500`}
                    >
                      + 配偶者
                    </button>
                    <button
                      type="button"
                      onClick={() => addFamilyRelative(selectedNode.id, 'child')}
                      className={`rounded-lg border py-1 text-[10.5px] font-semibold transition ${borderCls} hover:border-emerald-400 hover:text-emerald-500`}
                    >
                      + 子を追加
                    </button>
                  </div>
                </div>

                {/* キーパーソン二重枠トグル */}
                <label className="flex items-center justify-between cursor-pointer pt-0.5 text-[11px]">
                  <span className="font-semibold">キーパーソン二重枠（KP）</span>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedNode.data.isKeyPerson)}
                    onChange={(e) =>
                      updateNodeData(selectedNode.id, {
                        isKeyPerson: e.target.checked,
                      })
                    }
                  />
                </label>

                <div className="grid grid-cols-5 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateEntity(selectedEntity.id, {
                        genogramGender: undefined,
                      })
                    }
                    className={`rounded-lg border py-1 text-[10.5px] font-semibold transition ${
                      !selectedEntity.genogramGender
                        ? activeIndigoBtnCls
                        : `${borderCls} hover:border-slate-500`
                    }`}
                  >
                    なし
                  </button>
                  {(
                    ['male', 'female', 'other', 'unknown'] as GenogramGender[]
                  ).map((g) => {
                    const active = selectedEntity.genogramGender === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() =>
                          updateEntity(selectedEntity.id, { genogramGender: g })
                        }
                        title={GENOGRAM_GENDER_META[g].label}
                        className={`rounded-lg border py-1 text-[11px] font-bold transition ${
                          active
                            ? activeAmberBtnCls
                            : `${borderCls} hover:border-slate-500`
                        }`}
                      >
                        {GENOGRAM_GENDER_META[g].symbol}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedEntity.isDeceased)}
                      onChange={(e) =>
                        updateEntity(selectedEntity.id, {
                          isDeceased: e.target.checked,
                        })
                      }
                    />
                    <span>故人（✕ 記号）</span>
                  </label>

                  <select
                    value={
                      selectedEntity.generation === undefined
                        ? ''
                        : String(selectedEntity.generation)
                    }
                    onChange={(e) =>
                      updateEntity(selectedEntity.id, {
                        generation:
                          e.target.value === ''
                            ? undefined
                            : Number(e.target.value),
                      })
                    }
                    title="家系図（世代別）整列で使う世代段"
                    className={`rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                  >
                    <option value="">世代: 自動</option>
                    {GENOGRAM_GENERATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                一言キャッチコピー（カード表示）
              </label>
              <input
                type="text"
                value={selectedEntity.tagline}
                onChange={(e) =>
                  updateEntity(selectedEntity.id, { tagline: e.target.value })
                }
                placeholder="例: 失われた記憶を追う青年"
                className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">
                詳細設定・性格・背景ストーリー
              </label>
              <textarea
                rows={4}
                value={selectedEntity.bio}
                onChange={(e) =>
                  updateEntity(selectedEntity.id, { bio: e.target.value })
                }
                placeholder="性格、過去、目的、口調、人間関係の特徴など自由に記入..."
                className={`w-full rounded-lg border px-2.5 py-1.5 outline-none resize-y ${inputCls}`}
              />
            </div>

            {/* タグ */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">タグ</label>
              <div className="flex flex-wrap gap-1">
                {selectedEntity.tags.map((t) => (
                  <span
                    key={t}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                      isLight
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-indigo-500/20 text-indigo-300'
                    }`}
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() =>
                        updateEntity(selectedEntity.id, {
                          tags: selectedEntity.tags.filter((x) => x !== t),
                        })
                      }
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="タグを追加してEnter"
                  className={`flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="rounded-lg bg-slate-700 px-2 py-1 text-white hover:bg-indigo-600"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* このマップ固有の状態メモ＆枠リンク＆別マップリンク */}
          <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
            <div className="text-[11px] font-bold text-amber-500">
              このマップ（{board.name}）固有の設定
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10.5px] text-slate-400">
                  リンクする陣営・エリア枠（複数選択可・整列時も追従）
                </label>
                {selectedNodeGroupIds.length > 0 && (
                  <span className="text-[10px] font-semibold text-indigo-400">
                    {selectedNodeGroupIds.length}枠
                  </span>
                )}
              </div>
              {boardGroupNodes.length === 0 ? (
                <div className="text-[10.5px] text-slate-500">
                  このマップに陣営・エリア枠がありません。
                </div>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {boardGroupNodes.map((g) => {
                    const checked = selectedNodeGroupIds.includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1 cursor-pointer transition ${
                          checked
                            ? 'border-indigo-500/60 bg-indigo-500/10'
                            : `${borderCls} hover:border-slate-500`
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            toggleNodeGroupLink(
                              selectedNode.id,
                              g.id,
                              e.target.checked
                            )
                          }
                        />
                        <span className="truncate text-[11px] font-medium">
                          {g.data.title || '無題の枠'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[10.5px] text-slate-400">
                この時点での状態・立場メモ
              </label>
              <input
                type="text"
                value={selectedNode.data.statusNote ?? ''}
                onChange={(e) =>
                  updateNodeData(selectedNode.id, { statusNote: e.target.value })
                }
                placeholder="例: 第1話時点では正体を隠している"
                className={`w-full rounded-lg border px-2 py-1 text-xs outline-none ${inputCls}`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10.5px] text-slate-400">
                関連する別マップへリンク（勢力別・別時期など）
              </label>
              <div className="flex gap-1">
                <select
                  value={selectedNode.data.linkedBoardId ?? ''}
                  onChange={(e) =>
                    updateNodeData(selectedNode.id, {
                      linkedBoardId: e.target.value || undefined,
                    })
                  }
                  className={`flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                >
                  <option value="">（リンクなし）</option>
                  {project.boards
                    .filter((b) => b.id !== board.id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
                {selectedNode.data.linkedBoardId && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveBoard(selectedNode.data.linkedBoardId!)
                    }
                    className="rounded-lg bg-violet-600 px-2 text-white hover:bg-violet-500"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* カスタム項目 */}
          <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400">
                カスタム設定項目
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
              project.customFields.map((cf) => {
                const val = selectedEntity.customValues?.[cf.id];
                const setVal = (nextVal: string | number | boolean) =>
                  updateEntity(selectedEntity.id, {
                    customValues: {
                      ...selectedEntity.customValues,
                      [cf.id]: nextVal,
                    },
                  });

                return (
                  <div key={cf.id} className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-400">
                      {cf.name}
                    </label>
                    {cf.type === 'boolean' ? (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) => setVal(e.target.checked)}
                        />
                        <span>{Boolean(val) ? 'ON' : 'OFF'}</span>
                      </label>
                    ) : cf.type === 'select' ? (
                      <select
                        value={String(val ?? '')}
                        onChange={(e) => setVal(e.target.value)}
                        className={`w-full rounded-lg border px-2 py-1 text-xs outline-none ${inputCls}`}
                      >
                        <option value="">（未選択）</option>
                        {(cf.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={cf.type === 'number' ? 'number' : 'text'}
                        value={String(val ?? '')}
                        placeholder={cf.placeholder}
                        onChange={(e) =>
                          setVal(
                            cf.type === 'number'
                              ? e.target.value === ''
                                ? ''
                                : Number(e.target.value)
                              : e.target.value
                          )
                        }
                        className={`w-full rounded-lg border px-2 py-1 text-xs outline-none ${inputCls}`}
                      />
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* この人物の関係性一覧＆クイック接続 */}
          <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400">
                現在のマップ上の関係 ({relatedEdges.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => startConnectFromNode(selectedNode.id)}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold transition ${
                    isLight
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-600 hover:text-white'
                      : 'bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white'
                  }`}
                >
                  <Link2 className="h-3 w-3" />
                  クリック接続
                </button>
                {relatedEdges.length > 0 && (
                  <button
                    type="button"
                    onClick={() => disconnectAllNodeEdges(selectedNode.id)}
                    title="すべての関係を解除"
                    className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                  >
                    <Unlink className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {relatedEdges.length > 0 && (
              <div className="space-y-1">
                {relatedEdges.map((edge) => {
                  const isSource = edge.source === selectedNode.id;
                  const otherId = isSource ? edge.target : edge.source;
                  const otherName = getNodeName(otherId);
                  const d = edge.data;
                  const relMeta =
                    RELATION_TYPE_META[d?.relationType ?? 'neutral'];
                  return (
                    <div
                      key={edge.id}
                      onClick={() => setSelectedEdgeId(edge.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 cursor-pointer transition ${borderCls} hover:border-indigo-400`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-bold">
                          {isSource ? '→ ' : '← '}
                          {otherName}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          [{relMeta.shortLabel}] {d?.label || 'ラベルなし'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteEdge(edge.id);
                        }}
                        className="rounded p-1 text-slate-400 hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* クイック関係追加 */}
            {otherNodes.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-700/30 pt-2">
                <div className="text-[10.5px] text-slate-400">
                  別の人物と関係を結ぶ
                </div>
                <select
                  value={quickTargetNodeId}
                  onChange={(e) => setQuickTargetNodeId(e.target.value)}
                  className={`w-full rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                >
                  <option value="">相手を選択...</option>
                  {otherNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {getNodeName(n.id)}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1">
                  <select
                    value={quickRelType}
                    onChange={(e) =>
                      setQuickRelType(e.target.value as RelationType)
                    }
                    className={`rounded-lg border px-1.5 py-1 text-[11px] outline-none ${inputCls}`}
                  >
                    {(Object.keys(RELATION_TYPE_META) as RelationType[]).map(
                      (rt) => (
                        <option key={rt} value={rt}>
                          {RELATION_TYPE_META[rt].shortLabel}
                        </option>
                      )
                    )}
                  </select>
                  <input
                    type="text"
                    value={quickRelLabel}
                    onChange={(e) => setQuickRelLabel(e.target.value)}
                    placeholder="関係ラベル"
                    className={`rounded-lg border px-2 py-1 text-[11px] outline-none ${inputCls}`}
                  />
                </div>
                <button
                  type="button"
                  disabled={!quickTargetNodeId}
                  onClick={() => {
                    if (!quickTargetNodeId) return;
                    const edgeId = connectNodesDirect(
                      selectedNode.id,
                      quickTargetNodeId,
                      {
                        relationType: quickRelType,
                        label: quickRelLabel,
                      }
                    );
                    if (edgeId) {
                      setQuickTargetNodeId('');
                      setQuickRelLabel('');
                    }
                  }}
                  className="w-full rounded-lg bg-indigo-600 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 transition"
                >
                  関係を結ぶ
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // ===== 4. 未選択時：現在のマップ＆プロジェクト全体設定 =====
  return (
    <aside className={`flex h-full w-80 shrink-0 flex-col border-l transition-colors ${panelClass}`}>
      <div className={`flex items-center gap-2 border-b px-4 py-3 ${borderCls}`}>
        <Info className="h-4 w-4 text-indigo-400" />
        <span className="text-sm font-bold">マップ＆プロジェクト設定</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
          <div className={`text-[11px] font-bold ${accentIndigoText}`}>
            現在のエコマップ情報
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-slate-400">マップ名</label>
            <input
              type="text"
              value={board.name}
              onChange={(e) => updateBoardMeta(board.id, { name: e.target.value })}
              className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">カテゴリ</label>
              <input
                type="text"
                value={board.category}
                onChange={(e) =>
                  updateBoardMeta(board.id, { category: e.target.value })
                }
                className={`w-full rounded-lg border px-2 py-1 outline-none ${inputCls}`}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">
                {project.eraLabel}
              </label>
              <input
                type="text"
                value={board.eraOrScope}
                onChange={(e) =>
                  updateBoardMeta(board.id, { eraOrScope: e.target.value })
                }
                className={`w-full rounded-lg border px-2 py-1 outline-none ${inputCls}`}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-slate-400">マップ概要</label>
            <textarea
              rows={3}
              value={board.description}
              onChange={(e) =>
                updateBoardMeta(board.id, { description: e.target.value })
              }
              className={`w-full rounded-lg border px-2.5 py-1.5 outline-none resize-y ${inputCls}`}
            />
          </div>
        </div>

        <div className={`rounded-xl border p-3 space-y-2.5 ${subCardCls}`}>
          <div className="text-[11px] font-bold text-slate-400">
            プロジェクト全体設定・軸ラベル
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-slate-400">プロジェクト名</label>
            <input
              type="text"
              value={project.name}
              onChange={(e) => updateProjectMeta({ name: e.target.value })}
              className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-slate-400">サブタイトル</label>
            <input
              type="text"
              value={project.subtitle}
              onChange={(e) => updateProjectMeta({ subtitle: e.target.value })}
              className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputCls}`}
            />
          </div>
          <div className="grid grid-cols-1 gap-2">
            <div className="space-y-1">
              <label className="text-[10.5px] text-slate-400">所属軸の表示名</label>
              <input
                type="text"
                value={project.affiliationLabel}
                onChange={(e) =>
                  updateProjectMeta({ affiliationLabel: e.target.value })
                }
                className={`w-full rounded-lg border px-2 py-1 outline-none ${inputCls}`}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10.5px] text-slate-400">役割軸の表示名</label>
              <input
                type="text"
                value={project.roleLabel}
                onChange={(e) => updateProjectMeta({ roleLabel: e.target.value })}
                className={`w-full rounded-lg border px-2 py-1 outline-none ${inputCls}`}
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-3 text-[11px] leading-relaxed text-indigo-300">
          <div className="font-bold mb-1">操作のヒント</div>
          <ul className="list-disc pl-4 space-y-1 opacity-90">
            <li>上部<strong>「範囲選択」</strong>（または <strong>Shift+ドラッグ</strong> / <strong>Ctrl+A</strong>）で複数要素を囲むと、右パネルで設定を一括変更できます</li>
            <li>キャンバスの空白を<strong>ダブルクリック</strong>で新規人物を追加</li>
            <li>カードの<strong>リンクアイコン</strong>または上部<strong>「関係接続」</strong>でクリックするだけで関係を結べます</li>
            <li>関係線をクリックすると<strong>非対称な感情（A→B / B→A）</strong>や<strong>対立ギザギザ線</strong>を設定できます</li>
          </ul>
        </div>
      </div>
    </aside>
  );
};
