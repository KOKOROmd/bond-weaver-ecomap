import { memo, useMemo } from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import { Layers, Shield, Link2, Maximize } from 'lucide-react';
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

    const laneBg = isLight ? theme.lightLaneBg : theme.laneBg;
    const laneBorder = isLight ? theme.lightLaneBorder : theme.laneBorder;
    const headerBg = isLight ? theme.lightHeaderBg : theme.headerBg;
    const badgeText = isLight ? theme.lightBadgeText : theme.badgeText;

    return (
      <div
        style={{
          backgroundColor: laneBg,
          borderColor: selected ? '#6366f1' : laneBorder,
        }}
        className="h-full w-full min-w-[280px] min-h-[180px] rounded-2xl border-2 border-dashed transition-colors flex flex-col justify-between pointer-events-none"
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
          className={`group-frame-header pointer-events-auto cursor-grab active:cursor-grabbing flex flex-col gap-1 rounded-t-xl px-3.5 py-2 border-b ${
            isLight ? 'border-slate-200/80' : 'border-white/10'
          } ${headerBg}`}
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Layers className={`h-3.5 w-3.5 shrink-0 ${badgeText}`} />
              <div
                className={`truncate text-[13px] font-bold leading-tight ${
                  isLight ? 'text-slate-800' : 'text-slate-100'
                }`}
                title={data.title || '陣営・グループ枠'}
              >
                {data.title || '陣営・グループ枠'}
              </div>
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
              )}
            </div>
          </div>

          {(data.groupSubtitle || data.affiliationTag) && (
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

        {selected && (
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
