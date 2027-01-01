import { memo, useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  Position,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from '@xyflow/react';
import { Unlink } from 'lucide-react';
import type { AppEcoEdge } from '../../types/ecomap';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import { ACCENT_COLORS, RELATION_TYPE_META, UI_THEMES } from '../../utils/colors';

export interface EdgeRenderMeta {
  sourceOffset?: number;
  targetOffset?: number;
  sourceShortName?: string;
  targetShortName?: string;
  focusState?: 'normal' | 'highlighted' | 'dimmed';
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
 * 線の途中に描画する小さな方向矢印（▶）の座標と角度を算出する
 */
function computeInlineArrow(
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

  const [hovered, setHovered] = useState(false);
  const deleteEdge = useEcoMapStore((s) => s.deleteEdge);
  const setSelectedEdgeId = useEcoMapStore((s) => s.setSelectedEdgeId);
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  const meta = (data as (typeof data & { __renderMeta?: EdgeRenderMeta }) | undefined)
    ?.__renderMeta;
  const focusState = meta?.focusState ?? 'normal';
  const isDimmed = focusState === 'dimmed' && !selected && !hovered;

  // 案1：辺に沿った接続点の自動分散オフセットを適用
  const [adjSourceX, adjSourceY] = applySideOffset(
    sourceX,
    sourceY,
    sourcePosition,
    meta?.sourceOffset ?? 0
  );
  const [adjTargetX, adjTargetY] = applySideOffset(
    targetX,
    targetY,
    targetPosition,
    meta?.targetOffset ?? 0
  );

  const relType = data?.relationType ?? 'neutral';
  const relMeta = RELATION_TYPE_META[relType] ?? RELATION_TYPE_META.neutral;
  const genogramStyle = data?.genogramStyle ?? 'none';
  const curveStyle = data?.curveStyle ?? 'bezier';
  const isZigzag = Boolean(data?.zigzag);
  const isParallelMulti = genogramStyle === 'close' || genogramStyle === 'fused';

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
      sourcePosition,
      targetX: adjTargetX,
      targetY: adjTargetY,
      targetPosition,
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
      sourcePosition,
      targetX: adjTargetX,
      targetY: adjTargetY,
      targetPosition,
      curvature: 0.24,
    });
  }

  const label = data?.label?.trim() ?? '';
  const reverseLabel = data?.reverseLabel?.trim() ?? '';
  const direction = data?.direction ?? 'bidirectional';
  const isAsymmetric = direction === 'asymmetric';
  const isUnidirectional = direction === 'unidirectional';
  const isBidirectional = direction === 'bidirectional';
  const hasLabel = Boolean(label || (isAsymmetric && reverseLabel));
  const showControls = hovered || selected;

  const accentHex =
    ACCENT_COLORS[data?.color ?? relMeta.defaultColor]?.hex ??
    palette.defaultEdgeHex;
  const strokeColor =
    typeof style?.stroke === 'string' ? style.stroke : accentHex;

  // 案2：線途中の方向矢印（線の長さが十分ある場合のみ描画）
  const edgeLen = Math.hypot(adjTargetX - adjSourceX, adjTargetY - adjSourceY);
  const showInlineArrows =
    edgeLen > 120 && direction !== 'undirected' && !isZigzag && !isParallelMulti;

  // ジェノグラム用の平行線（親密=二重線 / 癒着=三重線）と中央記号（別居/ / 離婚// / 断絶||）の座標計算
  const edgeDx = adjTargetX - adjSourceX;
  const edgeDy = adjTargetY - adjSourceY;
  const unitX = edgeLen > 0.5 ? edgeDx / edgeLen : 1;
  const unitY = edgeLen > 0.5 ? edgeDy / edgeLen : 0;
  const normX = -unitY;
  const normY = unitX;
  const edgeAngleDeg = (Math.atan2(edgeDy, edgeDx) * 180) / Math.PI;
  // ラベルがある場合はラベルに隠れない位置（t=0.33）にジェノグラム記号を配置
  const markerT = hasLabel && edgeLen > 140 ? 0.33 : 0.5;
  const markerX = adjSourceX + edgeDx * markerT;
  const markerY = adjSourceY + edgeDy * markerT;
  const parallelOffsets =
    genogramStyle === 'close'
      ? [-3.4, 3.4]
      : genogramStyle === 'fused'
      ? [-4.8, 0, 4.8]
      : [];
  const baseStrokeWidth =
    typeof style?.strokeWidth === 'number' ? style.strokeWidth : 2;

  const forwardArrow = showInlineArrows
    ? computeInlineArrow(
        adjSourceX,
        adjSourceY,
        adjTargetX,
        adjTargetY,
        isUnidirectional ? 0.72 : 0.74,
        false
      )
    : null;
  const backwardArrow =
    showInlineArrows && (isBidirectional || isAsymmetric)
      ? computeInlineArrow(
          adjSourceX,
          adjSourceY,
          adjTargetX,
          adjTargetY,
          0.26,
          true
        )
      : null;

  const srcShort = meta?.sourceShortName || '';
  const tgtShort = meta?.targetShortName || '';

  return (
    <>
      <g
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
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
            transform={`translate(${markerX.toFixed(1)}, ${markerY.toFixed(1)}) rotate(${edgeAngleDeg.toFixed(1)})`}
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

      {(hasLabel || showControls) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: isDimmed ? 'none' : 'all',
              opacity: isDimmed ? 0.12 : 1,
              transition: 'opacity 160ms ease',
              zIndex:
                hovered || selected
                  ? 35
                  : focusState === 'highlighted'
                  ? 14
                  : 8,
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className="nodrag nopan flex items-center gap-1"
          >
            {hasLabel && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedEdgeId(id);
                }}
                style={{
                  backgroundColor: palette.edgeLabelBgHex,
                  borderColor: selected
                    ? '#6366f1'
                    : focusState === 'highlighted'
                    ? accentHex
                    : accentHex,
                  color: palette.edgeLabelTextHex,
                }}
                className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold shadow-sm transition hover:scale-103 text-left leading-tight ${
                  focusState === 'highlighted' ? 'ring-2 ring-indigo-400/50 shadow-md' : ''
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
                  </span>
                )}
              </button>
            )}

            {showControls && !isDimmed && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteEdge(id);
                }}
                title="この関係線を切り離す"
                className="inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-md hover:bg-rose-500 transition cursor-pointer"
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
