import { memo, useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  Position,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  useInternalNode,
  type EdgeProps,
} from '@xyflow/react';
import { Unlink } from 'lucide-react';
import type { AppEcoEdge } from '../../types/ecomap';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import { ACCENT_COLORS, RELATION_TYPE_META, UI_THEMES } from '../../utils/colors';
import { getEdgeSidePoint, resolveBestEdgeSides } from '../../utils/edgeGeometry';

export interface EdgeRenderMeta {
  sourceOffset?: number;
  targetOffset?: number;
  sourceShortName?: string;
  targetShortName?: string;
  focusState?: 'normal' | 'highlighted' | 'dimmed';
  searchMatched?: boolean;
  diffStatus?: 'added' | 'changed' | 'removed' | 'unchanged';
  aggregatedCount?: number;
}

/**
 * 接続辺の向きに応じて、ノード外周（辺）に沿って始点・終点を分散シフトする
 */
function applySideOffset(
  x: number,
  y: number,
  pos: Position,
  offset: number
): [number, number] {
  if (!offset) return [x, y];
  if (pos === Position.Top || pos === Position.Bottom) {
    return [x + offset, y];
  }
  return [x, y + offset];
}

/**
 * @xyflow/react の getBezierPath と同じ制御点計算を行い、三次ベジェ曲線上の点と接線角度を求める
 */
function calculateControlOffset(distance: number, curvature: number): number {
  if (distance >= 0) return 0.5 * distance;
  return curvature * 25 * Math.sqrt(-distance);
}

function getBezierControlPoint(
  pos: Position,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  c: number
): [number, number] {
  switch (pos) {
    case Position.Left:
      return [x1 - calculateControlOffset(x1 - x2, c), y1];
    case Position.Right:
      return [x1 + calculateControlOffset(x2 - x1, c), y1];
    case Position.Top:
      return [x1, y1 - calculateControlOffset(y1 - y2, c)];
    case Position.Bottom:
      return [x1, y1 + calculateControlOffset(y2 - y1, c)];
  }
}

function evaluateCubicBezier(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
  t: number,
  reverse = false
): { x: number; y: number; angleDeg: number } {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;

  const x =
    mt2 * mt * p0x + 3 * mt2 * t * p1x + 3 * mt * t2 * p2x + t2 * t * p3x;
  const y =
    mt2 * mt * p0y + 3 * mt2 * t * p1y + 3 * mt * t2 * p2y + t2 * t * p3y;

  let dx =
    3 * mt2 * (p1x - p0x) + 6 * mt * t * (p2x - p1x) + 3 * t2 * (p3x - p2x);
  let dy =
    3 * mt2 * (p1y - p0y) + 6 * mt * t * (p2y - p1y) + 3 * t2 * (p3y - p2y);

  if (reverse) {
    dx = -dx;
    dy = -dy;
  }
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { x, y, angleDeg };
}

/**
 * エコマップ標準の「緊張・対立・ストレス」を表すギザギザ線（SVGパス）を生成する
 */
function buildZigzagPath(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  amplitude = 6.5,
  segmentLength = 16
): [string, number, number] {
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy);
  const labelX = (sx + tx) / 2;
  const labelY = (sy + ty) / 2;

  if (dist < 40) {
    return [`M ${sx} ${sy} L ${tx} ${ty}`, labelX, labelY];
  }

  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;

  const margin = Math.min(24, dist * 0.2);
  const usable = dist - margin * 2;
  const steps = Math.max(4, Math.floor(usable / segmentLength));
  const stepLen = usable / steps;

  const parts: string[] = [
    `M ${sx.toFixed(1)} ${sy.toFixed(1)}`,
    `L ${(sx + ux * margin).toFixed(1)} ${(sy + uy * margin).toFixed(1)}`,
  ];

  for (let i = 1; i < steps; i++) {
    const along = margin + i * stepLen;
    const sign = i % 2 === 0 ? 1 : -1;
    const px = sx + ux * along + nx * amplitude * sign;
    const py = sy + uy * along + ny * amplitude * sign;
    parts.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
  }

  parts.push(
    `L ${(tx - ux * margin).toFixed(1)} ${(ty - uy * margin).toFixed(1)}`,
    `L ${tx.toFixed(1)} ${ty.toFixed(1)}`
  );

  return [parts.join(' '), labelX, labelY];
}

/**
 * 直線上の位置と角度を算出する
 */
function computeLinearPoint(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  t: number,
  reverse = false
): { x: number; y: number; angleDeg: number } {
  const x = sx + (tx - sx) * t;
  const y = sy + (ty - sy) * t;
  const dx = reverse ? sx - tx : tx - sx;
  const dy = reverse ? sy - ty : ty - sy;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { x, y, angleDeg };
}

export const RelationEdge = memo((props: EdgeProps<AppEcoEdge>) => {
  const {
    id,
    source,
    target,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    style,
    markerStart,
    markerEnd,
    data,
    selected,
  } = props;

  const sourceInternalNode = useInternalNode(source);
  const targetInternalNode = useInternalNode(target);

  const [hovered, setHovered] = useState(false);
  const deleteEdge = useEcoMapStore((s) => s.deleteEdge);
  const setSelectedEdgeId = useEcoMapStore((s) => s.setSelectedEdgeId);
  const setHoveredEdgeId = useEcoMapStore((s) => s.setHoveredEdgeId);
  const isExporting = useEcoMapStore((s) => s.isExporting);
  const isCompactZoomStore = useEcoMapStore((s) => s.isCompactZoom);
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];
  const isCompactZoom = !isExporting && isCompactZoomStore;

  const meta = (data as (typeof data & { __renderMeta?: EdgeRenderMeta }) | undefined)
    ?.__renderMeta;
  const focusState = meta?.focusState ?? 'normal';
  const isSearchMatched = Boolean(meta?.searchMatched);
  const effectiveSelected = Boolean(selected) && !isExporting;
  const effectiveHovered = hovered && !isExporting;
  const isDimmed =
    !isExporting &&
    !isSearchMatched &&
    focusState === 'dimmed' &&
    !effectiveSelected &&
    !effectiveHovered;

  // リアルタイムで両ノードの実際の描画矩形から最適な接続辺（上下左右）と接続点座標を自動算出
  let effectiveSourcePos: Position = sourcePosition;
  let effectiveTargetPos: Position = targetPosition;
  let adjSourceX: number;
  let adjSourceY: number;
  let adjTargetX: number;
  let adjTargetY: number;

  const srcW = sourceInternalNode?.measured?.width;
  const srcH = sourceInternalNode?.measured?.height;
  const tgtW = targetInternalNode?.measured?.width;
  const tgtH = targetInternalNode?.measured?.height;

  if (
    sourceInternalNode &&
    targetInternalNode &&
    srcW &&
    srcH &&
    tgtW &&
    tgtH
  ) {
    const srcRect = {
      x: sourceInternalNode.internals.positionAbsolute.x,
      y: sourceInternalNode.internals.positionAbsolute.y,
      w: srcW,
      h: srcH,
    };
    const tgtRect = {
      x: targetInternalNode.internals.positionAbsolute.x,
      y: targetInternalNode.internals.positionAbsolute.y,
      w: tgtW,
      h: tgtH,
    };
    const sides = resolveBestEdgeSides(srcRect, tgtRect);
    effectiveSourcePos = sides.sourcePos;
    effectiveTargetPos = sides.targetPos;
    const sp = getEdgeSidePoint(
      srcRect,
      effectiveSourcePos,
      meta?.sourceOffset ?? 0
    );
    const tp = getEdgeSidePoint(
      tgtRect,
      effectiveTargetPos,
      meta?.targetOffset ?? 0
    );
    adjSourceX = sp.x;
    adjSourceY = sp.y;
    adjTargetX = tp.x;
    adjTargetY = tp.y;
  } else {
    [adjSourceX, adjSourceY] = applySideOffset(
      sourceX,
      sourceY,
      sourcePosition,
      meta?.sourceOffset ?? 0
    );
    [adjTargetX, adjTargetY] = applySideOffset(
      targetX,
      targetY,
      targetPosition,
      meta?.targetOffset ?? 0
    );
  }

  const relType = data?.relationType ?? 'neutral';
  const relMeta = RELATION_TYPE_META[relType] ?? RELATION_TYPE_META.neutral;
  const genogramStyle = data?.genogramStyle ?? 'none';
  const curveStyle = data?.curveStyle ?? 'bezier';
  const isZigzag = Boolean(data?.zigzag);
  const isParallelMulti = genogramStyle === 'close' || genogramStyle === 'fused';
  const curvature = 0.24;

  let edgePath: string;
  let labelX: number;
  let labelY: number;

  if (isZigzag) {
    [edgePath, labelX, labelY] = buildZigzagPath(
      adjSourceX,
      adjSourceY,
      adjTargetX,
      adjTargetY,
      6.5,
      16
    );
  } else if (curveStyle === 'smoothstep') {
    [edgePath, labelX, labelY] = getSmoothStepPath({
      sourceX: adjSourceX,
      sourceY: adjSourceY,
      sourcePosition: effectiveSourcePos,
      targetX: adjTargetX,
      targetY: adjTargetY,
      targetPosition: effectiveTargetPos,
      borderRadius: 14,
    });
  } else if (curveStyle === 'straight') {
    [edgePath, labelX, labelY] = getStraightPath({
      sourceX: adjSourceX,
      sourceY: adjSourceY,
      targetX: adjTargetX,
      targetY: adjTargetY,
    });
  } else {
    [edgePath, labelX, labelY] = getBezierPath({
      sourceX: adjSourceX,
      sourceY: adjSourceY,
      sourcePosition: effectiveSourcePos,
      targetX: adjTargetX,
      targetY: adjTargetY,
      targetPosition: effectiveTargetPos,
      curvature,
    });
  }

  // 曲線（bezier）用の制御点（矢印・ジェノグラム記号を曲線上に正確に配置するため）
  const isBezier = !isZigzag && !isParallelMulti && curveStyle === 'bezier';
  const [c1x, c1y] = isBezier
    ? getBezierControlPoint(
        effectiveSourcePos,
        adjSourceX,
        adjSourceY,
        adjTargetX,
        adjTargetY,
        curvature
      )
    : [adjSourceX, adjSourceY];
  const [c2x, c2y] = isBezier
    ? getBezierControlPoint(
        effectiveTargetPos,
        adjTargetX,
        adjTargetY,
        adjSourceX,
        adjSourceY,
        curvature
      )
    : [adjTargetX, adjTargetY];

  const samplePoint = (t: number, reverse = false) =>
    isBezier
      ? evaluateCubicBezier(
          adjSourceX,
          adjSourceY,
          c1x,
          c1y,
          c2x,
          c2y,
          adjTargetX,
          adjTargetY,
          t,
          reverse
        )
      : computeLinearPoint(
          adjSourceX,
          adjSourceY,
          adjTargetX,
          adjTargetY,
          t,
          reverse
        );

  const label = data?.label?.trim() ?? '';
  const reverseLabel = data?.reverseLabel?.trim() ?? '';
  const direction = data?.direction ?? 'bidirectional';
  const isAsymmetric = direction === 'asymmetric';
  const isUnidirectional = direction === 'unidirectional';
  const isBidirectional = direction === 'bidirectional';
  const hasExtraBadge = Boolean(
    (meta?.diffStatus && meta.diffStatus !== 'unchanged') ||
      (meta?.aggregatedCount && meta.aggregatedCount > 1) ||
      (data?.energyFlow && data.energyFlow !== 'none')
  );
  const hasLabel = Boolean(label || (isAsymmetric && reverseLabel) || hasExtraBadge);
  const showControls =
    !isExporting &&
    !meta?.aggregatedCount &&
    meta?.diffStatus !== 'removed' &&
    (effectiveHovered || effectiveSelected);
  const showLabelNow =
    hasLabel && (!isCompactZoom || effectiveHovered || effectiveSelected || isSearchMatched);

  const accentHex =
    ACCENT_COLORS[data?.color ?? relMeta.defaultColor]?.hex ??
    palette.defaultEdgeHex;
  const strokeColor =
    typeof style?.stroke === 'string' ? style.stroke : accentHex;

  // 線途中の方向矢印（線の長さが十分ある場合のみ描画）
  const edgeLen = Math.hypot(adjTargetX - adjSourceX, adjTargetY - adjSourceY);
  const showInlineArrows =
    edgeLen > 120 &&
    direction !== 'undirected' &&
    !isZigzag &&
    !isParallelMulti &&
    curveStyle !== 'smoothstep';

  // ジェノグラム用の平行線（親密=二重線 / 癒着=三重線）と中央記号（別居/ / 離婚// / 断絶||）の座標計算
  const edgeDx = adjTargetX - adjSourceX;
  const edgeDy = adjTargetY - adjSourceY;
  const unitX = edgeLen > 0.5 ? edgeDx / edgeLen : 1;
  const unitY = edgeLen > 0.5 ? edgeDy / edgeLen : 0;
  const normX = -unitY;
  const normY = unitX;

  // ラベルがある場合はラベルに隠れない位置（t=0.33）にジェノグラム記号を配置
  const markerT = hasLabel && edgeLen > 140 ? 0.33 : 0.5;
  const markerPt = samplePoint(markerT, false);

  const parallelOffsets =
    genogramStyle === 'close'
      ? [-3.4, 3.4]
      : genogramStyle === 'fused'
      ? [-4.8, 0, 4.8]
      : [];
  const baseStrokeWidth =
    typeof style?.strokeWidth === 'number' ? style.strokeWidth : 2;

  const forwardArrow = showInlineArrows
    ? samplePoint(isUnidirectional ? 0.72 : 0.74, false)
    : null;
  const backwardArrow =
    showInlineArrows && (isBidirectional || isAsymmetric)
      ? samplePoint(0.26, true)
      : null;

  const srcShort = meta?.sourceShortName || '';
  const tgtShort = meta?.targetShortName || '';

  const handleEnter = () => {
    setHovered(true);
    setHoveredEdgeId(id);
  };

  const handleLeave = () => {
    setHovered(false);
    setHoveredEdgeId(null);
  };

  return (
    <>
      <g
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        style={{
          opacity: isDimmed ? 0.14 : 1,
          transition: 'opacity 160ms ease',
        }}
      >
        {isParallelMulti ? (
          <>
            {/* クリック判定用の透明な太パス */}
            <path
              d={`M ${adjSourceX} ${adjSourceY} L ${adjTargetX} ${adjTargetY}`}
              fill="none"
              stroke="transparent"
              strokeWidth={24}
            />
            {parallelOffsets.map((off, idx) => (
              <line
                key={idx}
                x1={adjSourceX + normX * off}
                y1={adjSourceY + normY * off}
                x2={adjTargetX + normX * off}
                y2={adjTargetY + normY * off}
                stroke={strokeColor}
                strokeWidth={Math.max(1.6, baseStrokeWidth * 0.72)}
                strokeLinecap="round"
              />
            ))}
          </>
        ) : (
          <BaseEdge
            id={id}
            path={edgePath}
            markerStart={markerStart}
            markerEnd={markerEnd}
            interactionWidth={28}
            style={style}
          />
        )}

        {/* ジェノグラム記号：別居 (/) / 離婚 (//) / 断絶 (||) */}
        {(genogramStyle === 'separation' ||
          genogramStyle === 'divorce' ||
          genogramStyle === 'cutoff') && (
          <g
            transform={`translate(${markerPt.x.toFixed(1)}, ${markerPt.y.toFixed(1)}) rotate(${markerPt.angleDeg.toFixed(1)})`}
            className="pointer-events-none"
          >
            {genogramStyle === 'separation' && (
              <line
                x1="-5"
                y1="9"
                x2="5"
                y2="-9"
                stroke={strokeColor}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            )}
            {genogramStyle === 'divorce' && (
              <>
                <line
                  x1="-9"
                  y1="9"
                  x2="1"
                  y2="-9"
                  stroke={strokeColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <line
                  x1="-1"
                  y1="9"
                  x2="9"
                  y2="-9"
                  stroke={strokeColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </>
            )}
            {genogramStyle === 'cutoff' && (
              <>
                <rect
                  x="-5"
                  y="-6"
                  width="10"
                  height="12"
                  fill={palette.canvasBgHex}
                />
                <line
                  x1="-5"
                  y1="-10"
                  x2="-5"
                  y2="10"
                  stroke={strokeColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <line
                  x1="5"
                  y1="-10"
                  x2="5"
                  y2="10"
                  stroke={strokeColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </>
            )}
          </g>
        )}

        {/* 線途中のインライン方向矢印（▶） */}
        {forwardArrow && (
          <g
            transform={`translate(${forwardArrow.x.toFixed(1)}, ${forwardArrow.y.toFixed(1)}) rotate(${forwardArrow.angleDeg.toFixed(1)})`}
            className="pointer-events-none"
          >
            <polygon
              points="-5,-4 6,0 -5,4"
              fill={strokeColor}
              stroke={palette.canvasBgHex}
              strokeWidth="1.2"
            />
          </g>
        )}
        {backwardArrow && (
          <g
            transform={`translate(${backwardArrow.x.toFixed(1)}, ${backwardArrow.y.toFixed(1)}) rotate(${backwardArrow.angleDeg.toFixed(1)})`}
            className="pointer-events-none"
          >
            <polygon
              points="-5,-4 6,0 -5,4"
              fill={strokeColor}
              stroke={palette.canvasBgHex}
              strokeWidth="1.2"
            />
          </g>
        )}
      </g>

      {(showLabelNow || showControls) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: isDimmed ? 'none' : 'all',
              opacity: isDimmed ? 0.12 : 1,
              transition: 'opacity 160ms ease',
              zIndex:
                effectiveHovered || effectiveSelected
                  ? 35
                  : isSearchMatched || focusState === 'highlighted'
                  ? 14
                  : 8,
            }}
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            className="nodrag nopan relative flex items-center justify-center"
          >
            {showLabelNow && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedEdgeId(id);
                }}
                style={{
                  backgroundColor: palette.edgeLabelBgHex,
                  borderColor: effectiveSelected
                    ? '#6366f1'
                    : isSearchMatched
                    ? '#f59e0b'
                    : accentHex,
                  color: palette.edgeLabelTextHex,
                }}
                className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold shadow-sm transition hover:scale-103 text-left leading-tight ${
                  isSearchMatched
                    ? 'ring-2 ring-amber-400 shadow-md'
                    : focusState === 'highlighted' && !isExporting
                    ? 'ring-2 ring-indigo-400/50 shadow-md'
                    : ''
                }`}
              >
                {isAsymmetric && reverseLabel ? (
                  <div className="flex flex-col gap-0.5">
                    <span className="flex items-center gap-1">
                      <span
                        style={{ color: accentHex }}
                        className="font-bold whitespace-nowrap"
                      >
                        {srcShort ? `${srcShort}→` : '→'}
                      </span>
                      <span>{label || '（未入力）'}</span>
                    </span>
                    <span className="flex items-center gap-1 opacity-90">
                      <span
                        style={{ color: accentHex }}
                        className="font-bold whitespace-nowrap"
                      >
                        {tgtShort ? `${tgtShort}→` : '←'}
                      </span>
                      <span>{reverseLabel}</span>
                    </span>
                  </div>
                ) : (
                  <span className="flex items-center gap-1">
                    {meta?.diffStatus === 'added' && (
                      <span className="rounded bg-emerald-600 px-1 py-0.2 text-[9px] font-bold text-white">
                        +新規
                      </span>
                    )}
                    {meta?.diffStatus === 'changed' && (
                      <span className="rounded bg-amber-500 px-1 py-0.2 text-[9px] font-bold text-slate-950">
                        変化
                      </span>
                    )}
                    {meta?.diffStatus === 'removed' && (
                      <span className="rounded bg-rose-600 px-1 py-0.2 text-[9px] font-bold text-white">
                        消滅
                      </span>
                    )}
                    {meta?.aggregatedCount && meta.aggregatedCount > 1 && (
                      <span className="rounded bg-indigo-600 px-1 py-0.2 text-[9px] font-bold text-white">
                        集約 {meta.aggregatedCount}件
                      </span>
                    )}
                    {isZigzag && <span className="text-rose-500">⚡</span>}
                    {isUnidirectional && srcShort && (
                      <span
                        style={{ color: accentHex }}
                        className="font-bold whitespace-nowrap"
                      >
                        {srcShort}→
                      </span>
                    )}
                    {isBidirectional && (
                      <span style={{ color: accentHex }} className="font-bold">
                        ⇄
                      </span>
                    )}
                    <span>{label}</span>
                    {data?.energyFlow && data.energyFlow !== 'none' && (
                      <span
                        title="エネルギー・資源の流れ（エコマップ記号）"
                        className="ml-0.5 rounded bg-emerald-500/15 px-1 text-[9.5px] font-bold text-emerald-500"
                      >
                        {data.energyFlow === 'to_target'
                          ? '資源→'
                          : data.energyFlow === 'to_source'
                          ? '←資源'
                          : '⇄資源'}
                      </span>
                    )}
                  </span>
                )}
              </button>
            )}

            {/* ホバー・選択時の削除ボタン：ラベルがあるときは上に浮かせてラベルが横にずれないようにする */}
            {showControls && !isDimmed && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteEdge(id);
                }}
                title="この関係線を切り離す"
                className={`${
                  showLabelNow
                    ? 'absolute -top-6 left-1/2 -translate-x-1/2'
                    : ''
                } inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-md hover:bg-rose-500 transition cursor-pointer`}
              >
                <Unlink className="h-3 w-3" />
                <span>削除</span>
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

RelationEdge.displayName = 'RelationEdge';
