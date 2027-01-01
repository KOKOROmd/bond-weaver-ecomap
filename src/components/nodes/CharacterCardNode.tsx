import React, { memo, useEffect, useMemo, useState } from 'react';
import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type NodeProps,
} from '@xyflow/react';
import {
  User,
  Building2,
  MapPin,
  Sparkles,
  StickyNote,
  Layers,
  Star,
  ExternalLink,
  Link2,
  Unlink,
  Minimize2,
  Maximize2,
  UserPlus,
  Zap,
  Shield,
  Briefcase,
} from 'lucide-react';
import type { AppEcoNode, EcoNodeKind, GenogramGender } from '../../types/ecomap';
import {
  ACCENT_COLORS,
  ECO_NODE_KIND_META,
  GENOGRAM_GENERATION_OPTIONS,
  UI_THEMES,
} from '../../utils/colors';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import { matchesNodeSearch } from '../../utils/search';
import { getEntityAffiliations } from '../../utils/affiliations';

/**
 * ジェノグラム標準の人物記号（□男性 / ○女性 / ◇その他 / ?不明、本人二重枠、故人✕）
 */
const GenogramSymbolIcon: React.FC<{
  gender?: GenogramGender;
  isFocus?: boolean;
  isDeceased?: boolean;
  color: string;
  size?: number;
}> = ({ gender, isFocus, isDeceased, color, size = 18 }) => {
  const g = gender ?? 'unknown';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      {g === 'male' && (
        <>
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="1.5"
            fill="none"
            stroke={color}
            strokeWidth="2.1"
          />
          {isFocus && (
            <rect
              x="6.5"
              y="6.5"
              width="11"
              height="11"
              rx="1"
              fill="none"
              stroke={color}
              strokeWidth="1.5"
            />
          )}
        </>
      )}
      {g === 'female' && (
        <>
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="none"
            stroke={color}
            strokeWidth="2.1"
          />
          {isFocus && (
            <circle
              cx="12"
              cy="12"
              r="5.6"
              fill="none"
              stroke={color}
              strokeWidth="1.5"
            />
          )}
        </>
      )}
      {g === 'other' && (
        <>
          <polygon
            points="12,2.5 21.5,12 12,21.5 2.5,12"
            fill="none"
            stroke={color}
            strokeWidth="2.1"
          />
          {isFocus && (
            <polygon
              points="12,6.2 17.8,12 12,17.8 6.2,12"
              fill="none"
              stroke={color}
              strokeWidth="1.5"
            />
          )}
        </>
      )}
      {g === 'unknown' && (
        <>
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="none"
            stroke={color}
            strokeWidth="1.8"
            strokeDasharray="3 2.5"
          />
          <text
            x="12"
            y="16"
            textAnchor="middle"
            fontSize="12"
            fontWeight="700"
            fill={color}
          >
            ?
          </text>
        </>
      )}
      {isDeceased && (
        <g stroke="#f43f5e" strokeWidth="2.2" strokeLinecap="round">
          <line x1="4" y1="4" x2="20" y2="20" />
          <line x1="20" y1="4" x2="4" y2="20" />
        </g>
      )}
    </svg>
  );
};

const KIND_ICONS: Record<EcoNodeKind, React.ComponentType<{ className?: string }>> = {
  character: User,
  organization: Building2,
  place: MapPin,
  concept: Sparkles,
  note: StickyNote,
  group: Layers,
};

export const CharacterCardNode = memo(
  ({ id, data, selected }: NodeProps<AppEcoNode>) => {
    const uiTheme = useEcoMapStore((s) => s.uiTheme);
    const isLight = UI_THEMES[uiTheme].isLight;

    const project = useEcoMapStore(
      (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
    );
    const board = useMemo(
      () =>
        project.boards.find((b) => b.id === project.activeBoardId) ??
        project.boards[0],
      [project]
    );

    const entity = useMemo(
      () =>
        data.entityId
          ? project.entities.find((e) => e.id === data.entityId)
          : undefined,
      [project.entities, data.entityId]
    );

    const searchQuery = useEcoMapStore((s) => s.searchQuery);
    const filterAffiliation = useEcoMapStore((s) => s.filterAffiliation);
    const filterKind = useEcoMapStore((s) => s.filterKind);

    const connectMode = useEcoMapStore((s) => s.connectMode);
    const connectSourceNodeId = useEcoMapStore((s) => s.connectSourceNodeId);
    const startConnectFromNode = useEcoMapStore((s) => s.startConnectFromNode);

    const selectedNodeId = useEcoMapStore((s) => s.selectedNodeId);
    const hoveredNodeId = useEcoMapStore((s) => s.hoveredNodeId);
    const hoveredEdgeId = useEcoMapStore((s) => s.hoveredEdgeId);
    const focusHighlightEnabled = useEcoMapStore((s) => s.focusHighlightEnabled);
    const focusHopDepth = useEcoMapStore((s) => s.focusHopDepth);
    const isExporting = useEcoMapStore((s) => s.isExporting);
    const isCompactZoomStore = useEcoMapStore((s) => s.isCompactZoom);
    const isCompactZoom = !isExporting && isCompactZoomStore;

    const addConnectedCharacter = useEcoMapStore((s) => s.addConnectedCharacter);
    const setActiveBoard = useEcoMapStore((s) => s.setActiveBoard);
    const updateEntity = useEcoMapStore((s) => s.updateEntity);
    const updateNodeData = useEcoMapStore((s) => s.updateNodeData);
    const setFocusNode = useEcoMapStore((s) => s.setFocusNode);
    const toggleNodeMinimized = useEcoMapStore((s) => s.toggleNodeMinimized);

    const updateNodeInternals = useUpdateNodeInternals();
    const [isEditingName, setIsEditingName] = useState(false);

    useEffect(() => {
      updateNodeInternals(id);
    }, [id, data.minimized, isCompactZoom, updateNodeInternals]);

    const effectiveKind = entity?.kind ?? data.kind;
    const effectiveColor = entity?.color ?? data.color ?? 'indigo';
    const displayName = entity?.name ?? data.title ?? '（無題）';
    const theme = ACCENT_COLORS[effectiveColor] ?? ACCENT_COLORS.indigo;
    const kindMeta = ECO_NODE_KIND_META[effectiveKind] ?? ECO_NODE_KIND_META.character;
    const Icon = KIND_ICONS[effectiveKind] ?? User;

    const linkedBoard = data.linkedBoardId
      ? project.boards.find((b) => b.id === data.linkedBoardId)
      : undefined;

    // 接続モード中の状態
    const isConnectSource = connectMode && connectSourceNodeId === id;
    const isAlreadyConnectedToSource = useMemo(() => {
      if (!connectMode || !connectSourceNodeId || connectSourceNodeId === id) {
        return false;
      }
      return board.edges.some(
        (e) =>
          (e.source === connectSourceNodeId && e.target === id) ||
          (e.source === id && e.target === connectSourceNodeId)
      );
    }, [connectMode, connectSourceNodeId, id, board.edges]);

    const entityAffiliations = useMemo(
      () => getEntityAffiliations(entity),
      [entity]
    );

    // 検索・フィルタ一致判定
    const hasActiveFilter =
      searchQuery.trim() !== '' ||
      filterAffiliation.trim() !== '' ||
      filterKind !== '';

    const matchesFilter = hasActiveFilter
      ? matchesNodeSearch(
          { id, data, position: { x: 0, y: 0 } } as AppEcoNode,
          entity,
          searchQuery,
          filterAffiliation,
          filterKind
        )
      : true;

    const visibleCustomFields = project.customFields.filter((cf) => {
      if (!cf.showOnCard) return false;
      const val = entity?.customValues?.[cf.id];
      return val !== undefined && val !== '' && val !== false;
    });

    // ホバー中のエッジの両端ノードかどうか
    const isHoveredEdgeEndpoint = useMemo(() => {
      if (!hoveredEdgeId || isExporting) return false;
      const edge = board.edges.find((e) => e.id === hoveredEdgeId);
      if (!edge) return false;
      return edge.source === id || edge.target === id;
    }, [hoveredEdgeId, isExporting, board.edges, id]);

    // 選択・ホバー時の関係フォーカス判定（1次/2次ホップ対応・検索一致カードは常に通常の濃さを維持）
    const focusDimmed = useMemo(() => {
      if (isExporting || !focusHighlightEnabled || connectMode) return false;
      if (hasActiveFilter && matchesFilter) return false;
      if (hoveredEdgeId) {
        return !isHoveredEdgeEndpoint;
      }
      const focusId = hoveredNodeId ?? selectedNodeId;
      if (!focusId || focusId === id) return false;
      const focusNode = board.nodes.find((n) => n.id === focusId);
      if (!focusNode || focusNode.data.kind === 'group') return false;

      // 1ホップ判定
      const hop1 = new Set<string>();
      for (const e of board.edges) {
        if (e.source === focusId) hop1.add(e.target);
        else if (e.target === focusId) hop1.add(e.source);
      }
      if (hop1.has(id)) return false;

      // 2ホップ判定
      if (focusHopDepth >= 2) {
        for (const e of board.edges) {
          if ((hop1.has(e.source) && e.target === id) || (hop1.has(e.target) && e.source === id)) {
            return false;
          }
        }
      }
      return true;
    }, [
      isExporting,
      focusHighlightEnabled,
      focusHopDepth,
      connectMode,
      hasActiveFilter,
      matchesFilter,
      hoveredEdgeId,
      isHoveredEdgeEndpoint,
      hoveredNodeId,
      selectedNodeId,
      id,
      board.nodes,
      board.edges,
    ]);

    const effectiveSelected = Boolean(selected) && !isExporting;
    const dimmed = !isExporting && ((hasActiveFilter && !matchesFilter) || focusDimmed);
    const highlighted = !isExporting && hasActiveFilter && matchesFilter;
    const isMinimized = Boolean(data.minimized);

    const cardBg = isLight ? theme.lightBg : theme.bg;
    const cardBorder = isLight ? theme.lightBorder : theme.border;
    const headerBg = isLight ? theme.lightHeaderBg : theme.headerBg;
    const badgeBg = isLight ? theme.lightBadgeBg : theme.badgeBg;
    const badgeText = isLight ? theme.lightBadgeText : theme.badgeText;

    const handleCommonClass = isLight
      ? '!h-3.5 !w-3.5 !border-2 !border-white !bg-indigo-500 shadow transition-transform hover:scale-135'
      : '!h-3.5 !w-3.5 !border-2 !border-slate-900 !bg-indigo-400 shadow transition-transform hover:scale-135';

    const handleNameChange = (val: string) => {
      if (entity) {
        updateEntity(entity.id, { name: val });
      } else {
        updateNodeData(id, { title: val });
      }
    };

    const initialChar = (displayName.trim()[0] || '?').toUpperCase();
    const hasGenogramSymbol = Boolean(
      entity?.genogramGender || entity?.isDeceased
    );
    const generationMeta =
      entity?.generation !== undefined
        ? GENOGRAM_GENERATION_OPTIONS.find((o) => o.value === entity.generation)
        : undefined;

    // 縮小時の簡略表示（LOD: zoom < 0.55）
    if (isCompactZoom) {
      return (
        <div
          className={`group relative w-[240px] rounded-2xl border-2 px-3 py-3 transition-all duration-150 ${cardBg} ${cardBorder} ${
            effectiveSelected
              ? 'ring-3 ring-indigo-500 shadow-[0_8px_28px_rgba(99,102,241,0.35)]'
              : isHoveredEdgeEndpoint
              ? 'ring-3 ring-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.45)]'
              : highlighted
              ? 'ring-3 ring-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.4)]'
              : data.isFocus
              ? 'ring-2 ring-amber-400/90'
              : isLight
              ? 'shadow-md'
              : 'shadow-lg shadow-black/50'
          } ${
          data.isKeyPerson
            ? 'outline-2 outline-offset-3 outline-emerald-500/85'
            : ''
        } ${dimmed ? 'opacity-25' : 'opacity-100'}`}
        >
          <Handle type="source" position={Position.Top} id="top" className={handleCommonClass} />
          <Handle type="source" position={Position.Right} id="right" className={handleCommonClass} />
          <Handle type="source" position={Position.Bottom} id="bottom" className={handleCommonClass} />
          <Handle type="source" position={Position.Left} id="left" className={handleCommonClass} />
          <div className="flex items-center gap-3">
            <div
              style={{ borderColor: theme.hex }}
              className={`flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-3 text-2xl font-bold shadow ${badgeBg} ${badgeText}`}
            >
              {entity?.avatarDataUrl ? (
                <img
                  src={entity.avatarDataUrl}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                entity?.avatarEmoji || initialChar
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className={`line-clamp-2 text-[17px] font-extrabold leading-snug ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {displayName}
              </div>
              {entity?.affiliation && (
                <div className={`mt-0.5 truncate text-xs font-semibold ${badgeText}`}>
                  {entity.affiliation}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // 最小表示モード：一般的なジェノグラム（□男 / ○女 / ◇その他 / 二重枠=本人 / ✕=故人）＆エコマップ（楕円＝社会資源・組織・場所）表示
    if (isMinimized) {
      const resolvedMinGender:
        | 'male'
        | 'female'
        | 'other'
        | 'unknown'
        | 'default_circle' = entity?.genogramGender
        ? entity.genogramGender
        : /男|male/i.test(entity?.genderOrType ?? '')
        ? 'male'
        : /女|female/i.test(entity?.genderOrType ?? '')
        ? 'female'
        : 'default_circle';

      const ageMatch = (entity?.ageOrSpec ?? '').match(/\d+\s*歳?/);
      const shortAge = ageMatch ? ageMatch[0].replace(/\s+/g, '') : '';

      const minHandleClass = `${handleCommonClass} !opacity-0 group-hover:!opacity-100`;
      const symbolFill = isLight ? '#ffffff' : '#0f172a';
      const symbolStroke = isConnectSource
        ? '#10b981'
        : effectiveSelected
        ? '#6366f1'
        : isHoveredEdgeEndpoint
        ? '#38bdf8'
        : data.isFocus
        ? '#f59e0b'
        : theme.hex;

      const labelPillBg = isLight
        ? 'bg-white/90 text-slate-900 border-slate-200/80'
        : 'bg-slate-900/90 text-slate-100 border-slate-700/80';

      const miniActionButtons = (
        <div
          className={`nodrag absolute -top-2.5 -right-2 z-20 flex items-center gap-0.5 rounded-full border px-1 py-0.5 shadow-md transition-opacity ${
            isLight
              ? 'border-slate-200 bg-white/95'
              : 'border-slate-700 bg-slate-900/95'
          } ${
            effectiveSelected || isConnectSource
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              startConnectFromNode(id);
            }}
            title="他の人物・要素とクリックで関係を結ぶ／切り離す"
            className={`rounded-full p-1 transition ${
              isConnectSource
                ? 'bg-emerald-600 text-white'
                : isLight
                ? 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600'
                : 'text-slate-400 hover:bg-slate-800 hover:text-emerald-300'
            }`}
          >
            <Link2 className="h-2.5 w-2.5" />
          </button>
          {linkedBoard && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveBoard(linkedBoard.id, data.linkedNodeId);
              }}
              title={`関連マップ: ${linkedBoard.name} へ移動`}
              className="rounded-full p-1 text-violet-400 hover:bg-violet-500 hover:text-white transition"
            >
              <ExternalLink className="h-2.5 w-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleNodeMinimized(id);
            }}
            title="詳細カード表示に戻す"
            className={`rounded-full p-1 transition ${
              isLight
                ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Maximize2 className="h-2.5 w-2.5" />
          </button>
        </div>
      );

      // 人物：ジェノグラム／エコマップ標準記号（□男性 / ○女性・標準 / ◇その他 / 二重枠=中心本人 / ✕=故人）
      if (effectiveKind === 'character') {
        return (
          <div
            className={`group relative flex w-[116px] flex-col items-center py-1 transition-all duration-150 ${
              connectMode && connectSourceNodeId ? 'cursor-pointer' : ''
            } ${
          data.isKeyPerson
            ? 'outline-2 outline-offset-3 outline-emerald-500/85'
            : ''
        } ${dimmed ? 'opacity-25' : 'opacity-100'}`}
          >
            <Handle type="source" position={Position.Top} id="top" className={minHandleClass} />
            <Handle type="source" position={Position.Right} id="right" className={minHandleClass} />
            <Handle type="source" position={Position.Bottom} id="bottom" className={minHandleClass} />
            <Handle type="source" position={Position.Left} id="left" className={minHandleClass} />

            {miniActionButtons}

            {/* ジェノグラム／エコマップ人物記号 */}
            <div
              className={`relative flex items-center justify-center rounded-full transition-transform ${
                effectiveSelected || isConnectSource || highlighted
                  ? 'scale-105 drop-shadow-[0_0_10px_rgba(99,102,241,0.45)]'
                  : 'drop-shadow-sm'
              }`}
            >
              <svg
                width="60"
                height="60"
                viewBox="0 0 60 60"
                className="overflow-visible"
                aria-label={displayName}
              >
                {resolvedMinGender === 'male' && (
                  <>
                    <rect
                      x="6"
                      y="6"
                      width="48"
                      height="48"
                      rx="3"
                      fill={symbolFill}
                      stroke={symbolStroke}
                      strokeWidth="2.8"
                    />
                    {data.isFocus && (
                      <rect
                        x="12"
                        y="12"
                        width="36"
                        height="36"
                        rx="2"
                        fill="none"
                        stroke={symbolStroke}
                        strokeWidth="1.9"
                      />
                    )}
                  </>
                )}

                {(resolvedMinGender === 'female' ||
                  resolvedMinGender === 'default_circle') && (
                  <>
                    <circle
                      cx="30"
                      cy="30"
                      r="24"
                      fill={symbolFill}
                      stroke={symbolStroke}
                      strokeWidth="2.8"
                    />
                    {data.isFocus && (
                      <circle
                        cx="30"
                        cy="30"
                        r="18"
                        fill="none"
                        stroke={symbolStroke}
                        strokeWidth="1.9"
                      />
                    )}
                  </>
                )}

                {resolvedMinGender === 'other' && (
                  <>
                    <polygon
                      points="30,4 56,30 30,56 4,30"
                      fill={symbolFill}
                      stroke={symbolStroke}
                      strokeWidth="2.8"
                    />
                    {data.isFocus && (
                      <polygon
                        points="30,11 49,30 30,49 11,30"
                        fill="none"
                        stroke={symbolStroke}
                        strokeWidth="1.9"
                      />
                    )}
                  </>
                )}

                {resolvedMinGender === 'unknown' && (
                  <>
                    <circle
                      cx="30"
                      cy="30"
                      r="24"
                      fill={symbolFill}
                      stroke={symbolStroke}
                      strokeWidth="2.5"
                      strokeDasharray="5 3.5"
                    />
                    <text
                      x="30"
                      y="36"
                      textAnchor="middle"
                      fontSize="20"
                      fontWeight="700"
                      fill={symbolStroke}
                    >
                      ?
                    </text>
                  </>
                )}

                {/* 記号中央の年齢表記（標準ジェノグラム形式） */}
                {resolvedMinGender !== 'unknown' && shortAge && (
                  <text
                    x="30"
                    y="34"
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill={isLight ? '#1e293b' : '#f1f5f9'}
                  >
                    {shortAge}
                  </text>
                )}

                {/* 故人（✕記号） */}
                {entity?.isDeceased && (
                  <g stroke="#f43f5e" strokeWidth="2.8" strokeLinecap="round">
                    <line x1="10" y1="10" x2="50" y2="50" />
                    <line x1="50" y1="10" x2="10" y2="50" />
                  </g>
                )}
              </svg>
            </div>

            {/* 記号下の名前・役割ラベル */}
            <div className="mt-1 flex w-full flex-col items-center">
              {isEditingName ? (
                <input
                  type="text"
                  autoFocus
                  value={displayName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  onBlur={() => setIsEditingName(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      setIsEditingName(false);
                    }
                  }}
                  className={`nodrag w-full rounded px-1.5 py-0.5 text-center text-[11px] font-bold outline-none ring-1 ring-indigo-400 ${
                    isLight ? 'bg-white text-slate-900' : 'bg-slate-800 text-white'
                  }`}
                />
              ) : (
                <div
                  onDoubleClick={() => setIsEditingName(true)}
                  title="ダブルクリックで名前を直接編集"
                  className={`max-w-full rounded-md border px-1.5 py-0.5 text-center text-[11.5px] font-bold leading-tight shadow-xs cursor-text line-clamp-2 ${labelPillBg}`}
                >
                  {displayName}
                </div>
              )}
              {entity?.role && (
                <div
                  className={`mt-0.5 max-w-full truncate px-1 text-center text-[9.5px] font-medium ${
                    isLight ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  {entity.role}
                </div>
              )}
            </div>
          </div>
        );
      }

      // 組織・場所・出来事・メモ：エコマップ標準の楕円（社会資源・環境システム）表示
      const isConcept = effectiveKind === 'concept';
      const isNote = effectiveKind === 'note';
      return (
        <div
          style={{
            borderColor: symbolStroke,
            backgroundColor: symbolFill,
          }}
          className={`group relative flex min-w-[128px] max-w-[176px] flex-col items-center justify-center border-2 px-4 py-2.5 text-center transition-all duration-150 ${
            isNote ? 'rounded-xl' : 'rounded-full'
          } ${isConcept ? 'border-dashed' : ''} ${
            effectiveSelected
              ? 'ring-2 ring-indigo-500/70 shadow-lg'
              : isHoveredEdgeEndpoint
              ? 'ring-2 ring-sky-400 shadow-lg'
              : highlighted
              ? 'ring-2 ring-amber-400 shadow-lg'
              : 'shadow-md'
          } ${connectMode && connectSourceNodeId ? 'cursor-pointer' : ''} ${
            dimmed ? 'opacity-25' : 'opacity-100'
          }`}
        >
          <Handle type="source" position={Position.Top} id="top" className={minHandleClass} />
          <Handle type="source" position={Position.Right} id="right" className={minHandleClass} />
          <Handle type="source" position={Position.Bottom} id="bottom" className={minHandleClass} />
          <Handle type="source" position={Position.Left} id="left" className={minHandleClass} />

          {miniActionButtons}

          <div className="flex items-center justify-center gap-1 max-w-full">
            <Icon className={`h-3 w-3 shrink-0 ${badgeText}`} />
            {isEditingName ? (
              <input
                type="text"
                autoFocus
                value={displayName}
                onChange={(e) => handleNameChange(e.target.value)}
                onBlur={() => setIsEditingName(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    setIsEditingName(false);
                  }
                }}
                className={`nodrag w-28 rounded px-1 py-0.5 text-center text-xs font-bold outline-none ring-1 ring-indigo-400 ${
                  isLight ? 'bg-slate-100 text-slate-900' : 'bg-slate-800 text-white'
                }`}
              />
            ) : (
              <div
                onDoubleClick={() => setIsEditingName(true)}
                title="ダブルクリックで名称を直接編集"
                className={`line-clamp-2 text-[12px] font-bold leading-snug cursor-text ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {displayName}
              </div>
            )}
          </div>
          {entity?.role && (
            <div
              className={`mt-0.5 max-w-full truncate text-[9.5px] ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              {entity.role}
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        className={`group relative w-[274px] rounded-xl border transition-all duration-150 ${cardBg} ${cardBorder} ${
          isConnectSource
            ? 'ring-3 ring-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.45)]'
            : connectMode && connectSourceNodeId && isAlreadyConnectedToSource
            ? 'ring-2 ring-rose-400/80 hover:ring-rose-500 cursor-pointer'
            : connectMode && connectSourceNodeId
            ? 'hover:ring-3 hover:ring-emerald-400 cursor-pointer'
            : effectiveSelected
            ? 'ring-2 ring-indigo-500 shadow-[0_8px_28px_rgba(99,102,241,0.3)]'
            : isHoveredEdgeEndpoint
            ? 'ring-2 ring-sky-400 shadow-[0_0_22px_rgba(56,189,248,0.4)]'
            : data.isFocus
            ? 'ring-2 ring-amber-400/90 shadow-[0_6px_26px_rgba(245,158,11,0.28)]'
            : highlighted
            ? 'ring-2 ring-amber-400 shadow-[0_0_22px_rgba(245,158,11,0.32)]'
            : isLight
            ? 'shadow-md shadow-slate-900/8 hover:border-slate-400'
            : 'shadow-lg shadow-black/40 hover:border-slate-400/70'
        } ${
          data.isKeyPerson
            ? 'outline-2 outline-offset-3 outline-emerald-500/85'
            : ''
        } ${dimmed ? 'opacity-25' : 'opacity-100'}`}
      >
        {/* 4方向の接続ハンドル（ConnectionMode.Loose でどの方向からも相互接続可能） */}
        <Handle type="source" position={Position.Top} id="top" className={handleCommonClass} />
        <Handle type="source" position={Position.Right} id="right" className={handleCommonClass} />
        <Handle type="source" position={Position.Bottom} id="bottom" className={handleCommonClass} />
        <Handle type="source" position={Position.Left} id="left" className={handleCommonClass} />

        {/* 接続モード時のオーバーレイバッジ */}
        {connectMode && connectSourceNodeId && (
          <div className="pointer-events-none absolute -top-3 right-2 z-20">
            {isConnectSource ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                <Link2 className="h-2.5 w-2.5" />
                接続元（相手をクリック）
              </span>
            ) : isAlreadyConnectedToSource ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                <Unlink className="h-2.5 w-2.5" />
                クリックで切り離す
              </span>
            ) : (
              <span className="hidden group-hover:inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                <Link2 className="h-2.5 w-2.5" />
                クリックで関係を結ぶ
              </span>
            )}
          </div>
        )}

        {/* カードヘッダー */}
        <div
          className={`flex items-center justify-between gap-1 rounded-t-xl border-b ${
            isLight ? 'border-slate-200/90' : 'border-white/10'
          } px-2.5 py-1.5 ${headerBg}`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hasGenogramSymbol ? (
              <span
                title={`ジェノグラム記号${entity?.isDeceased ? '（故人）' : ''}${data.isFocus ? '（本人・二重枠）' : ''}`}
                className="inline-flex items-center"
              >
                <GenogramSymbolIcon
                  gender={entity?.genogramGender}
                  isFocus={Boolean(data.isFocus || data.isKeyPerson)}
                  isDeceased={entity?.isDeceased}
                  color={theme.hex}
                  size={16}
                />
              </span>
            ) : (
              <Icon className={`h-3.5 w-3.5 shrink-0 ${badgeText}`} />
            )}
            <span className={`truncate text-[11px] font-semibold tracking-wide ${badgeText}`}>
              {kindMeta.shortLabel}
            </span>
            {data.isFocus && (
              <span
                title="このエコマップの中心人物（ジェノグラム本人）"
                className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.2 text-[9.5px] font-bold ${
                  isLight
                    ? 'bg-amber-100 border-amber-300 text-amber-800'
                    : 'bg-amber-500/20 border-amber-400/40 text-amber-400'
                }`}
              >
                <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                中心
              </span>
            )}
            {data.isKeyPerson && (
              <span
                title="キーパーソン（二重枠）"
                className={`inline-flex items-center rounded-full border px-1.5 py-0.2 text-[9.5px] font-bold ${
                  isLight
                    ? 'bg-emerald-100 border-emerald-400 text-emerald-800'
                    : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                }`}
              >
                KP
              </span>
            )}
            {entity?.isDeceased && (
              <span
                title="故人"
                className={`inline-flex items-center rounded-full border px-1.5 py-0.2 text-[9.5px] font-bold ${
                  isLight
                    ? 'bg-rose-100 border-rose-300 text-rose-700'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-400'
                }`}
              >
                故人
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {entityAffiliations.length > 0 && !isMinimized && (
              <span
                className={`inline-flex max-w-[116px] items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                  isLight ? 'border-black/10' : 'border-white/10'
                } ${badgeBg} ${badgeText}`}
                title={`${project.affiliationLabel}: ${entityAffiliations.join(' / ')}`}
              >
                <Shield className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">{entityAffiliations[0]}</span>
                {entityAffiliations.length > 1 && (
                  <span className="shrink-0 font-bold opacity-85">
                    +{entityAffiliations.length - 1}
                  </span>
                )}
              </span>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFocusNode(id, true);
              }}
              title={
                data.isFocus
                  ? '中心人物として中央に放射整列'
                  : 'この人物を中心人物に設定して中央へ放射整列'
              }
              className={`nodrag rounded p-1 transition ${
                data.isFocus
                  ? 'text-amber-400 hover:bg-amber-500/20'
                  : isLight
                  ? 'text-slate-400 hover:bg-slate-200 hover:text-amber-600'
                  : 'text-slate-500 hover:bg-slate-700 hover:text-amber-300'
              }`}
            >
              <Star
                className={`h-3 w-3 ${data.isFocus ? 'fill-amber-400' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startConnectFromNode(id);
              }}
              title="他の人物・要素とクリックで関係を結ぶ／切り離す"
              className={`nodrag rounded p-1 transition ${
                isConnectSource
                  ? 'bg-emerald-600 text-white'
                  : isLight
                  ? 'text-slate-500 hover:bg-slate-200 hover:text-indigo-600'
                  : 'text-slate-400 hover:bg-slate-700 hover:text-emerald-300'
              }`}
            >
              <Link2 className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleNodeMinimized(id);
              }}
              title="最小表示（ジェノグラム・エコマップ記号）に折りたたむ"
              className={`nodrag rounded p-1 transition ${
                isLight
                  ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                  : 'text-slate-400 hover:bg-slate-700 hover:text-white'
              }`}
            >
              <Minimize2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* ===== 通常表示モード ===== */}
        <div className="px-3 py-2.5 space-y-2">
              {/* アバター＋名前・ふりがな・役割 */}
              <div className="flex items-start gap-2.5">
                <div
                  style={{ borderColor: theme.hex }}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 text-lg font-bold shadow-sm ${badgeBg} ${badgeText}`}
                >
                  {entity?.avatarDataUrl ? (
                    <img
                      src={entity.avatarDataUrl}
                      alt={displayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    entity?.avatarEmoji || initialChar
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {entity?.ruby && (
                    <div
                      className={`truncate text-[10px] leading-tight ${
                        isLight ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      {entity.ruby}
                    </div>
                  )}
                  {isEditingName ? (
                    <input
                      type="text"
                      autoFocus
                      value={displayName}
                      onChange={(e) => handleNameChange(e.target.value)}
                      onBlur={() => setIsEditingName(false)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          setIsEditingName(false);
                        }
                      }}
                      className={`nodrag w-full rounded px-1.5 py-0.5 text-sm font-bold outline-none ring-1 ring-indigo-400 ${
                        isLight
                          ? 'bg-slate-100 text-slate-900'
                          : 'bg-slate-800 text-white'
                      }`}
                    />
                  ) : (
                    <div
                      onDoubleClick={() => setIsEditingName(true)}
                      title="ダブルクリックで名前を直接編集"
                      className={`truncate text-[13.5px] font-bold leading-snug cursor-text ${
                        isLight ? 'text-slate-900' : 'text-slate-100'
                      }`}
                    >
                      {displayName}
                    </div>
                  )}

                  {entity?.role && (
                    <div
                      className={`mt-0.5 flex items-center gap-1 truncate text-[11px] ${
                        isLight ? 'text-slate-600' : 'text-slate-300'
                      }`}
                    >
                      <Briefcase className="h-2.5 w-2.5 shrink-0 opacity-70" />
                      <span className="truncate">{entity.role}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 複数陣営に所属している場合は全所属バッジをカード内にも表示 */}
              {entityAffiliations.length >= 2 && (
                <div className="flex flex-wrap gap-1">
                  {entityAffiliations.map((aff) => (
                    <span
                      key={aff}
                      className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                        isLight ? 'border-black/10' : 'border-white/10'
                      } ${badgeBg} ${badgeText}`}
                    >
                      <Shield className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate max-w-[115px]">{aff}</span>
                    </span>
                  ))}
                </div>
              )}

              {/* 年齢・種族・性別・世代などのクイックメタ */}
              {(entity?.ageOrSpec || entity?.genderOrType || generationMeta) && (
                <div className="flex flex-wrap gap-1 text-[10.5px]">
                  {generationMeta && (
                    <span
                      className={`rounded px-1.5 py-0.5 border font-medium ${
                        isLight
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                      }`}
                    >
                      {generationMeta.shortLabel}
                    </span>
                  )}
                  {entity?.ageOrSpec && (
                    <span
                      className={`rounded px-1.5 py-0.5 border ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-slate-800/80 border-slate-700 text-slate-300'
                      }`}
                    >
                      {entity.ageOrSpec}
                    </span>
                  )}
                  {entity?.genderOrType && (
                    <span
                      className={`rounded px-1.5 py-0.5 border ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-slate-800/80 border-slate-700 text-slate-300'
                      }`}
                    >
                      {entity.genderOrType}
                    </span>
                  )}
                </div>
              )}

              {/* キャッチコピー / 一言 */}
              {entity?.tagline && (
                <p
                  className={`line-clamp-2 text-[11.5px] leading-relaxed ${
                    isLight ? 'text-slate-600' : 'text-slate-300/90'
                  }`}
                >
                  {entity.tagline}
                </p>
              )}

              {/* ボード固有の現在状態メモ */}
              {data.statusNote && (
                <div
                  className={`rounded-md border px-2 py-1 text-[10.5px] leading-snug ${
                    isLight
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-amber-500/30 bg-amber-950/40 text-amber-200'
                  }`}
                >
                  <span className="font-semibold">状態: </span>
                  {data.statusNote}
                </div>
              )}

              {/* カスタム項目バッジ */}
              {visibleCustomFields.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {visibleCustomFields.map((cf) => {
                    const val = entity?.customValues?.[cf.id];
                    const display =
                      typeof val === 'boolean'
                        ? val
                          ? cf.name
                          : ''
                        : `${cf.name}: ${val}`;
                    if (!display) return null;
                    return (
                      <span
                        key={cf.id}
                        className={`inline-block max-w-full truncate rounded border px-1.5 py-0.5 text-[10px] ${
                          isLight
                            ? 'bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-slate-800/90 border-slate-700/80 text-slate-300'
                        }`}
                        title={display}
                      >
                        {display}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* 別マップへのジャンプボタン */}
              {linkedBoard && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveBoard(linkedBoard.id, data.linkedNodeId);
                  }}
                  className={`nodrag flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition ${
                    isLight
                      ? 'border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100'
                      : 'border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/30'
                  }`}
                >
                  <span className="truncate">↪ {linkedBoard.name}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </button>
              )}
            </div>

            {/* ホバー・選択時クイックバー：関連人物をワンクリック追加 */}
            {!isExporting && (
            <div
              className={`nodrag flex items-center justify-end gap-1 border-t px-2 py-1 rounded-b-xl transition-opacity ${
                isLight
                  ? 'border-slate-200/80 bg-slate-50/80'
                  : 'border-slate-800/80 bg-slate-950/50'
              } ${effectiveSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
            >
              <span className="mr-auto text-[10px] text-slate-500 pl-1">
                関連を追加:
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  addConnectedCharacter(id, 'trust', '仲間・協力');
                }}
                title="友好関係の新規キャラクターを追加"
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] transition ${
                  isLight
                    ? 'bg-sky-100 text-sky-800 hover:bg-sky-600 hover:text-white'
                    : 'bg-slate-800 text-sky-200 hover:bg-sky-600 hover:text-white'
                }`}
              >
                <UserPlus className="h-3 w-3" />
                友好
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  addConnectedCharacter(id, 'tension', '対立・警戒');
                }}
                title="対立関係（ギザギザ線）の新規キャラクターを追加"
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] transition ${
                  isLight
                    ? 'bg-rose-100 text-rose-800 hover:bg-rose-600 hover:text-white'
                    : 'bg-slate-800 text-rose-200 hover:bg-rose-600 hover:text-white'
                }`}
              >
                <Zap className="h-3 w-3" />
                対立
              </button>
            </div>
        )}
      </div>
    );
  }
);

CharacterCardNode.displayName = 'CharacterCardNode';
