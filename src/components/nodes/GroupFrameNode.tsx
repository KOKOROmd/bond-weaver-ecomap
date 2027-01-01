import { memo, useMemo } from 'react';
import { Handle, NodeResizer, Position, type NodeProps } from '@xyflow/react';
import {
  Layers,
  Shield,
  Link2,
  Maximize,
  Minimize2,
  Maximize2,
  Circle,
} from 'lucide-react';
import type { AppEcoNode } from '../../types/ecomap';
import { ACCENT_COLORS, UI_THEMES } from '../../utils/colors';
import { getNodeLinkedGroupIds } from '../../utils/affiliations';
import { useEcoMapStore } from '../../store/useEcoMapStore';

export const GroupFrameNode = memo(
  ({ id, data, selected }: NodeProps<AppEcoNode>) => {
    const uiTheme = useEcoMapStore((s) => s.uiTheme);
    const isLight = UI_THEMES[uiTheme].isLight;
    const theme = ACCENT_COLORS[data.color ?? 'sky'] ?? ACCENT_COLORS.sky;
    const updateGroupDimensions = useEcoMapStore((s) => s.updateGroupDimensions);
    const fitGroupToMembers = useEcoMapStore((s) => s.fitGroupToMembers);
    const toggleGroupCollapsed = useEcoMapStore((s) => s.toggleGroupCollapsed);
    const setSelectedNodeId = useEcoMapStore((s) => s.setSelectedNodeId);

    const project = useEcoMapStore(
      (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
    );
    const board = useMemo(
      () =>
        project.boards.find((b) => b.id === project.activeBoardId) ??
        project.boards[0],
      [project]
    );

    const linkedCount = useMemo(
      () =>
        board.nodes.filter(
          (n) =>
            n.data.kind !== 'group' &&
            getNodeLinkedGroupIds(n.data).includes(id)
        ).length,
      [board.nodes, id]
    );

    const isCircle = data.groupShape === 'circle';
    const isCollapsed = Boolean(data.groupCollapsed);

    const laneBg = isLight ? theme.lightLaneBg : theme.laneBg;
    const laneBorder = isLight ? theme.lightLaneBorder : theme.laneBorder;
    const headerBg = isLight ? theme.lightHeaderBg : theme.headerBg;
    const badgeText = isLight ? theme.lightBadgeText : theme.badgeText;

    // 折りたたみ時：コンパクトな集約カードとして表示（集約エッジ接続用ハンドルを持つ）
    if (isCollapsed) {
      return (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedNodeId(id);
          }}
          style={{
            backgroundColor: isLight ? '#ffffff' : '#0f172a',
            borderColor: selected ? '#6366f1' : theme.hex,
          }}
          className="group-frame-header pointer-events-auto cursor-grab active:cursor-grabbing w-[250px] rounded-2xl border-2 border-dashed shadow-lg px-3.5 py-2.5 flex flex-col gap-1.5 transition-all"
        >
          <Handle type="source" position={Position.Top} id="top" className="!opacity-0 !pointer-events-none" />
          <Handle type="source" position={Position.Right} id="right" className="!opacity-0 !pointer-events-none" />
          <Handle type="source" position={Position.Bottom} id="bottom" className="!opacity-0 !pointer-events-none" />
          <Handle type="source" position={Position.Left} id="left" className="!opacity-0 !pointer-events-none" />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {isCircle ? (
                <Circle className={`h-3.5 w-3.5 shrink-0 ${badgeText}`} />
              ) : (
                <Layers className={`h-3.5 w-3.5 shrink-0 ${badgeText}`} />
              )}
              <span
                className={`truncate text-xs font-bold ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {data.title || '陣営・グループ枠'}
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleGroupCollapsed(id);
              }}
              title="グループを展開"
              className={`nodrag inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                isLight
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  : 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
              }`}
            >
              <Maximize2 className="h-2.5 w-2.5" />
              展開
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>
              折りたたみ中（集約表示）
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${
                isLight
                  ? 'bg-slate-100 text-slate-700'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              <Link2 className="h-2.5 w-2.5" />
              {linkedCount}件
            </span>
          </div>
        </div>
      );
    }

    return (
      <div
        style={{
          backgroundColor: laneBg,
          borderColor: selected ? '#6366f1' : laneBorder,
        }}
        className={`h-full w-full min-w-[280px] min-h-[180px] border-2 border-dashed transition-colors flex flex-col justify-between pointer-events-none ${
          isCircle ? 'rounded-full' : 'rounded-2xl'
        }`}
      >
        <NodeResizer
          isVisible={selected}
          minWidth={280}
          minHeight={180}
          lineClassName="!border-indigo-500"
          handleClassName="!h-3 !w-3 !rounded-sm !bg-indigo-500 !border-white"
          onResizeEnd={(_event, params) => {
            updateGroupDimensions(
              id,
              Math.round(params.width),
              Math.round(params.height)
            );
          }}
        />

        {/* 枠上部ヘッダー：ここをクリック・ドラッグしたときのみ枠を選択・移動できる */}
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedNodeId(id);
          }}
          className={`group-frame-header pointer-events-auto cursor-grab active:cursor-grabbing flex flex-col gap-1 px-3.5 py-2 border-b ${
            isCircle
              ? 'mx-auto mt-2 rounded-full border shadow-sm max-w-[82%]'
              : 'rounded-t-xl'
          } ${isLight ? 'border-slate-200/80' : 'border-white/10'} ${headerBg}`}
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              {isCircle ? (
                <Circle className={`h-3.5 w-3.5 shrink-0 ${badgeText}`} />
              ) : (
                <Layers className={`h-3.5 w-3.5 shrink-0 ${badgeText}`} />
              )}
              <div
                className={`truncate text-[13px] font-bold leading-tight ${
                  isLight ? 'text-slate-800' : 'text-slate-100'
                }`}
                title={data.title || '陣営・グループ枠'}
              >
                {data.title || '陣営・グループ枠'}
              </div>
              {isCircle && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[9.5px] font-semibold whitespace-nowrap ${
                    isLight
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  世帯枠
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span
                title="この枠にリンクされているノード数（ドラッグや自動整列で一緒に動きます）"
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold border whitespace-nowrap ${
                  linkedCount > 0
                    ? isLight
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-indigo-500/20 text-indigo-200 border-indigo-400/30'
                    : isLight
                    ? 'bg-white/80 text-slate-500 border-slate-200'
                    : 'bg-slate-900/60 text-slate-400 border-white/10'
                }`}
              >
                <Link2 className="h-2.5 w-2.5" />
                {linkedCount}件
              </span>

              {linkedCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fitGroupToMembers(id);
                    }}
                    title="リンク済みノードに合わせて枠サイズを自動調整"
                    className={`nodrag inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap transition ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                        : 'border-white/15 bg-slate-900/80 text-slate-200 hover:bg-indigo-600 hover:text-white'
                    }`}
                  >
                    <Maximize className="h-2.5 w-2.5" />
                    フィット
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleGroupCollapsed(id);
                    }}
                    title="枠を折りたたんで集約エッジ表示にする"
                    className={`nodrag inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap transition ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-amber-50 hover:text-amber-700'
                        : 'border-white/15 bg-slate-900/80 text-slate-200 hover:bg-amber-600 hover:text-white'
                    }`}
                  >
                    <Minimize2 className="h-2.5 w-2.5" />
                    畳む
                  </button>
                </>
              )}
            </div>
          </div>

          {!isCircle && (data.groupSubtitle || data.affiliationTag) && (
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div
                className={`truncate text-[10.5px] leading-tight ${
                  isLight ? 'text-slate-600' : 'text-slate-300/80'
                }`}
                title={data.groupSubtitle || ''}
              >
                {data.groupSubtitle || ''}
              </div>
              {data.affiliationTag && (
                <span
                  className={`inline-flex items-center gap-1 shrink-0 rounded px-1.5 py-0.5 text-[10px] border whitespace-nowrap ${
                    isLight
                      ? 'bg-white/90 text-slate-700 border-slate-200'
                      : 'bg-slate-900/75 text-slate-200 border-white/15'
                  }`}
                >
                  <Shield className="h-2.5 w-2.5" />
                  {data.affiliationTag}
                </span>
              )}
            </div>
          )}
        </div>

        {selected && !isCircle && (
          <div
            className={`px-3 py-1 text-right text-[10px] select-none ${
              isLight ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            上部ヘッダーをドラッグするとリンク済みノードも一緒に移動します
          </div>
        )}
      </div>
    );
  }
);

GroupFrameNode.displayName = 'GroupFrameNode';
