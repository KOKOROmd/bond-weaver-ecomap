import React, { useMemo, useState } from 'react';
import { X, Users, Grid2x2, ArrowUpRight } from 'lucide-react';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import {
  ACCENT_COLORS,
  ECO_NODE_KIND_META,
  RELATION_TYPE_META,
  UI_THEMES,
} from '../../utils/colors';
import { formatEntityAffiliations } from '../../utils/affiliations';

interface RelationMatrixModalProps {
  onClose: () => void;
}

export const RelationMatrixModal: React.FC<RelationMatrixModalProps> = ({
  onClose,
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
  const placeEntityOnActiveBoard = useEcoMapStore(
    (s) => s.placeEntityOnActiveBoard
  );
  const setSelectedEdgeId = useEcoMapStore((s) => s.setSelectedEdgeId);
  const connectNodesDirect = useEcoMapStore((s) => s.connectNodesDirect);

  const [tab, setTab] = useState<'matrix' | 'directory'>('matrix');

  const entityMap = useMemo(
    () => new Map(project.entities.map((e) => [e.id, e])),
    [project.entities]
  );

  const boardCardNodes = useMemo(
    () => board.nodes.filter((n) => n.data.kind !== 'group'),
    [board.nodes]
  );

  // マトリクス検索用マップ (rowNodeId::colNodeId -> 複数エッジ対応の配列)
  const cellMap = useMemo(() => {
    type CellEntry = {
      edgeId: string;
      label: string;
      colorHex: string;
      symbol: string;
    };
    const map = new Map<string, CellEntry[]>();
    const pushCell = (key: string, entry: CellEntry) => {
      const list = map.get(key);
      if (list) list.push(entry);
      else map.set(key, [entry]);
    };

    for (const edge of board.edges) {
      const d = edge.data;
      const relMeta =
        RELATION_TYPE_META[d?.relationType ?? 'neutral'] ??
        RELATION_TYPE_META.neutral;
      const colorHex =
        ACCENT_COLORS[d?.color ?? relMeta.defaultColor]?.hex ?? '#64748b';
      const sym = d?.zigzag ? '⚡' : '';

      // source -> target
      pushCell(`${edge.source}::${edge.target}`, {
        edgeId: edge.id,
        label: d?.label || relMeta.shortLabel,
        colorHex,
        symbol: sym,
      });

      // target -> source
      if (d?.direction === 'asymmetric') {
        pushCell(`${edge.target}::${edge.source}`, {
          edgeId: edge.id,
          label: d?.reverseLabel || relMeta.shortLabel,
          colorHex,
          symbol: sym,
        });
      } else if (d?.direction === 'bidirectional' || d?.direction === 'undirected') {
        pushCell(`${edge.target}::${edge.source}`, {
          edgeId: edge.id,
          label: d?.label || relMeta.shortLabel,
          colorHex,
          symbol: sym,
        });
      }
    }
    return map;
  }, [board.edges]);

  const getNodeLabel = (nodeId: string) => {
    const n = boardCardNodes.find((x) => x.id === nodeId);
    if (!n) return '';
    const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
    return ent?.name ?? n.data.title ?? '（無題）';
  };

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div
        className={`flex max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl border shadow-2xl ${palette.modalBgClass}`}
      >
        <div
          className={`flex items-center justify-between border-b px-5 py-3.5 ${palette.panelBorderClass}`}
        >
          <div>
            <h2 className="text-base font-bold">
              関係性マトリクス（相関表）＆ キャラクター名簿
            </h2>
            <p className="text-xs text-slate-400">
              現在のマップ「{board.name}」の相関表と、プロジェクト全体の登録キャラクター一覧を俯瞰できます
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-500/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* タブ */}
        <div className={`flex border-b px-5 text-xs font-semibold ${palette.panelBorderClass}`}>
          <button
            type="button"
            onClick={() => setTab('matrix')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 transition ${
              tab === 'matrix'
                ? 'border-indigo-500 text-indigo-500'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5" />
            相関マトリクス ({boardCardNodes.length}×{boardCardNodes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('directory')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 transition ${
              tab === 'directory'
                ? 'border-indigo-500 text-indigo-500'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            全キャラクター設定一覧 ({project.entities.length})
          </button>
        </div>

        <div className="flex-1 overflow-auto p-5 text-xs">
          {tab === 'matrix' ? (
            boardCardNodes.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                現在のマップに要素が配置されていません。
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr>
                      <th
                        className={`sticky left-0 z-10 border p-2 text-[11px] text-slate-400 ${
                          isLight ? 'border-slate-200 bg-slate-100' : 'border-slate-800 bg-slate-950'
                        }`}
                      >
                        起点 ＼ 相手
                      </th>
                      {boardCardNodes.map((col) => (
                        <th
                          key={col.id}
                          className={`min-w-[115px] border p-2 text-[11px] font-bold ${
                            isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/90'
                          }`}
                        >
                          <div className="truncate max-w-[130px]">
                            {getNodeLabel(col.id)}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {boardCardNodes.map((row) => (
                      <tr key={row.id}>
                        <th
                          className={`sticky left-0 z-10 border p-2 text-[11px] font-bold ${
                            isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/95'
                          }`}
                        >
                          <div className="truncate max-w-[140px]">
                            {getNodeLabel(row.id)}
                          </div>
                        </th>
                        {boardCardNodes.map((col) => {
                          if (row.id === col.id) {
                            return (
                              <td
                                key={col.id}
                                className={`border p-2 text-center text-slate-400 ${
                                  isLight ? 'border-slate-200 bg-slate-100/60' : 'border-slate-800/80 bg-slate-950/40'
                                }`}
                              >
                                —
                              </td>
                            );
                          }
                          const cells = cellMap.get(`${row.id}::${col.id}`) ?? [];
                          return (
                            <td
                              key={col.id}
                              className={`group/cell border p-1.5 align-top transition ${
                                isLight ? 'border-slate-200' : 'border-slate-800/80'
                              } ${
                                cells.length === 0
                                  ? isLight
                                    ? 'hover:bg-indigo-50/60'
                                    : 'hover:bg-slate-800/60'
                                  : ''
                              }`}
                            >
                              {cells.length > 0 ? (
                                <div className="flex flex-col gap-1">
                                  {cells.map((cell) => (
                                    <button
                                      key={cell.edgeId}
                                      type="button"
                                      onClick={() => {
                                        setSelectedEdgeId(cell.edgeId, true);
                                        onClose();
                                      }}
                                      style={{
                                        borderColor: cell.colorHex,
                                        color: cell.colorHex,
                                      }}
                                      className={`inline-block max-w-[136px] truncate rounded border px-1.5 py-0.5 text-left text-[10.5px] font-semibold transition hover:scale-[1.02] cursor-pointer ${
                                        isLight
                                          ? 'bg-white hover:bg-indigo-50'
                                          : 'bg-slate-950/80 hover:bg-slate-800'
                                      }`}
                                      title={`${cell.label}（クリックで関係線を選択して表示）`}
                                    >
                                      {cell.symbol}
                                      {cell.label}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newEdgeId = connectNodesDirect(
                                      row.id,
                                      col.id
                                    );
                                    if (newEdgeId) {
                                      setSelectedEdgeId(newEdgeId, true);
                                      onClose();
                                    }
                                  }}
                                  title={`${getNodeLabel(row.id)} → ${getNodeLabel(col.id)} の関係を新規作成`}
                                  className={`flex w-full items-center justify-center rounded py-1 text-[10.5px] transition cursor-pointer ${
                                    isLight
                                      ? 'text-slate-300 group-hover/cell:bg-indigo-100 group-hover/cell:text-indigo-700'
                                      : 'text-slate-600 group-hover/cell:bg-indigo-500/20 group-hover/cell:text-indigo-200'
                                  }`}
                                >
                                  <span className="group-hover/cell:hidden">・</span>
                                  <span className="hidden font-semibold group-hover/cell:inline">
                                    + 関係を作成
                                  </span>
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {project.entities.map((ent) => {
                const colorHex = ACCENT_COLORS[ent.color]?.hex ?? '#6366f1';
                return (
                  <div
                    key={ent.id}
                    className={`rounded-xl border p-3.5 space-y-2 ${
                      isLight ? 'border-slate-200 bg-white/80' : 'border-slate-800 bg-slate-950/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          style={{ borderColor: colorHex }}
                          className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 text-lg font-bold ${
                            isLight ? 'bg-slate-100' : 'bg-slate-900'
                          }`}
                        >
                          {ent.avatarDataUrl ? (
                            <img
                              src={ent.avatarDataUrl}
                              alt={ent.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            ent.avatarEmoji || ent.name[0]
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold">
                              {ent.name}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] ${
                                isLight ? 'bg-slate-200 text-slate-700' : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {ECO_NODE_KIND_META[ent.kind].shortLabel}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {[
                              formatEntityAffiliations(ent, '・'),
                              ent.role,
                              ent.ageOrSpec,
                            ]
                              .filter(Boolean)
                              .join(' / ')}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          placeEntityOnActiveBoard(ent.id);
                          onClose();
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition shrink-0 ${
                          isLight
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white'
                            : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500 hover:text-white'
                        }`}
                      >
                        マップへ
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </div>

                    {ent.tagline && (
                      <div
                        className={`text-[11.5px] font-medium ${
                          isLight ? 'text-indigo-700' : 'text-indigo-200'
                        }`}
                      >
                        「{ent.tagline}」
                      </div>
                    )}
                    {ent.bio && (
                      <p className="line-clamp-3 text-[11px] leading-relaxed opacity-80">
                        {ent.bio}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
