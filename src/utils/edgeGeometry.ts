import { Position } from '@xyflow/react';

export interface NodeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type EdgeSideId = 'top' | 'right' | 'bottom' | 'left';

export interface ResolvedEdgeSides {
  sourcePos: Position;
  targetPos: Position;
  sourceHandle: EdgeSideId;
  targetHandle: EdgeSideId;
}

/**
 * 2つのノード矩形の現在位置と縦横比（サイズ）から、
 * 矢印がカード裏へ回り込まず最も自然に結ばれる接続辺（上下左右）を決定する。
 */
export function resolveBestEdgeSides(
  src: NodeRect,
  tgt: NodeRect
): ResolvedEdgeSides {
  const scx = src.x + src.w / 2;
  const scy = src.y + src.h / 2;
  const tcx = tgt.x + tgt.w / 2;
  const tcy = tgt.y + tgt.h / 2;

  const dx = tcx - scx;
  const dy = tcy - scy;

  const halfW = (src.w + tgt.w) / 2;
  const halfH = (src.h + tgt.h) / 2;

  const nx = halfW > 0 ? Math.abs(dx) / halfW : Math.abs(dx);
  const ny = halfH > 0 ? Math.abs(dy) / halfH : Math.abs(dy);

  if (nx >= ny) {
    if (dx >= 0) {
      return {
        sourcePos: Position.Right,
        targetPos: Position.Left,
        sourceHandle: 'right',
        targetHandle: 'left',
      };
    }
    return {
      sourcePos: Position.Left,
      targetPos: Position.Right,
      sourceHandle: 'left',
      targetHandle: 'right',
    };
  }

  if (dy >= 0) {
    return {
      sourcePos: Position.Bottom,
      targetPos: Position.Top,
      sourceHandle: 'bottom',
      targetHandle: 'top',
    };
  }
  return {
    sourcePos: Position.Top,
    targetPos: Position.Bottom,
    sourceHandle: 'top',
    targetHandle: 'bottom',
  };
}

/**
 * ノード矩形の指定辺上の接続点座標を算出する（複数エッジ分散オフセット付き）。
 * オフセットは辺の角からはみ出さないように自動クランプする。
 */
export function getEdgeSidePoint(
  rect: NodeRect,
  pos: Position,
  offset = 0
): { x: number; y: number } {
  if (pos === Position.Top || pos === Position.Bottom) {
    const maxOff = Math.max(0, rect.w * 0.36);
    const clamped = Math.max(-maxOff, Math.min(maxOff, offset));
    return {
      x: rect.x + rect.w / 2 + clamped,
      y: pos === Position.Top ? rect.y : rect.y + rect.h,
    };
  }

  const maxOff = Math.max(0, rect.h * 0.36);
  const clamped = Math.max(-maxOff, Math.min(maxOff, offset));
  return {
    x: pos === Position.Left ? rect.x : rect.x + rect.w,
    y: rect.y + rect.h / 2 + clamped,
  };
}
