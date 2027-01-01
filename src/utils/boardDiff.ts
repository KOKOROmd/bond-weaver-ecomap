import type {
  AppEcoEdge,
  EcoMapBoard,
  EntityProfile,
} from '../types/ecomap';

export type EdgeDiffStatus = 'added' | 'changed' | 'removed' | 'unchanged';

export interface EdgeDiffItem {
  status: Exclude<EdgeDiffStatus, 'unchanged'>;
  edgeId: string;
  sourceName: string;
  targetName: string;
  beforeSummary?: string;
  afterSummary?: string;
}

export interface BoardDiffResult {
  /** 現在ボード上のエッジID -> 差分ステータス */
  edgeStatusMap: Map<string, EdgeDiffStatus>;
  /** 基準ボードにはあったが現在ボードで消滅した関係（両エンティティが現在ボードに存在する場合のゴーストエッジ） */
  removedGhostEdges: AppEcoEdge[];
  /** サマリー一覧（新規・変化・消滅） */
  items: EdgeDiffItem[];
  counts: {
    added: number;
    changed: number;
    removed: number;
  };
}

function summarizeEdge(edge: AppEcoEdge): string {
  const d = edge.data;
  if (!d) return '';
  const lbl =
    d.direction === 'asymmetric' && d.reverseLabel
      ? `${d.label || '→'} / ←${d.reverseLabel}`
      : d.label || '（ラベルなし）';
  return `${lbl} [${d.relationType}, ★${d.strength}]`;
}

function makeEntityPairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * 基準ボード（baseBoard）と現在のボード（currentBoard）の関係性差分を算出する。
 * 共通エンティティID（entityId）ベースで突き合わせるため、ボード間でノードIDが異なっても正確に比較できる。
 */
export function computeBoardRelationDiff(
  baseBoard: EcoMapBoard,
  currentBoard: EcoMapBoard,
  entityMap: Map<string, EntityProfile>
): BoardDiffResult {
  const baseNodeToEntity = new Map<string, string>();
  for (const n of baseBoard.nodes) {
    if (n.data.kind !== 'group' && n.data.entityId) {
      baseNodeToEntity.set(n.id, n.data.entityId);
    }
  }

  const curNodeToEntity = new Map<string, string>();
  const curEntityToNodeId = new Map<string, string>();
  for (const n of currentBoard.nodes) {
    if (n.data.kind !== 'group' && n.data.entityId) {
      curNodeToEntity.set(n.id, n.data.entityId);
      if (!curEntityToNodeId.has(n.data.entityId)) {
        curEntityToNodeId.set(n.data.entityId, n.id);
      }
    }
  }

  const baseByPair = new Map<string, AppEcoEdge>();
  for (const e of baseBoard.edges) {
    const se = baseNodeToEntity.get(e.source);
    const te = baseNodeToEntity.get(e.target);
    if (!se || !te) continue;
    baseByPair.set(makeEntityPairKey(se, te), e);
  }

  const edgeStatusMap = new Map<string, EdgeDiffStatus>();
  const matchedBasePairs = new Set<string>();
  const items: EdgeDiffItem[] = [];
  let added = 0;
  let changed = 0;
  let removed = 0;

  for (const e of currentBoard.edges) {
    const se = curNodeToEntity.get(e.source);
    const te = curNodeToEntity.get(e.target);
    if (!se || !te) {
      edgeStatusMap.set(e.id, 'unchanged');
      continue;
    }

    const pairKey = makeEntityPairKey(se, te);
    const baseEdge = baseByPair.get(pairKey);
    const srcName = entityMap.get(se)?.name ?? se;
    const tgtName = entityMap.get(te)?.name ?? te;

    if (!baseEdge) {
      edgeStatusMap.set(e.id, 'added');
      added++;
      items.push({
        status: 'added',
        edgeId: e.id,
        sourceName: srcName,
        targetName: tgtName,
        afterSummary: summarizeEdge(e),
      });
    } else {
      matchedBasePairs.add(pairKey);
      const b = baseEdge.data;
      const c = e.data;
      const isDifferent =
        b?.relationType !== c?.relationType ||
        b?.direction !== c?.direction ||
        (b?.label ?? '') !== (c?.label ?? '') ||
        (b?.reverseLabel ?? '') !== (c?.reverseLabel ?? '') ||
        (b?.strength ?? 3) !== (c?.strength ?? 3);

      if (isDifferent) {
        edgeStatusMap.set(e.id, 'changed');
        changed++;
        items.push({
          status: 'changed',
          edgeId: e.id,
          sourceName: srcName,
          targetName: tgtName,
          beforeSummary: summarizeEdge(baseEdge),
          afterSummary: summarizeEdge(e),
        });
      } else {
        edgeStatusMap.set(e.id, 'unchanged');
      }
    }
  }

  const removedGhostEdges: AppEcoEdge[] = [];
  for (const [pairKey, baseEdge] of baseByPair) {
    if (matchedBasePairs.has(pairKey)) continue;
    const se = baseNodeToEntity.get(baseEdge.source);
    const te = baseNodeToEntity.get(baseEdge.target);
    if (!se || !te) continue;
    removed++;
    const srcName = entityMap.get(se)?.name ?? se;
    const tgtName = entityMap.get(te)?.name ?? te;
    const ghostId = `diff_removed_${baseEdge.id}`;
    items.push({
      status: 'removed',
      edgeId: ghostId,
      sourceName: srcName,
      targetName: tgtName,
      beforeSummary: summarizeEdge(baseEdge),
    });

    const curSrcNode = curEntityToNodeId.get(se);
    const curTgtNode = curEntityToNodeId.get(te);
    if (curSrcNode && curTgtNode && curSrcNode !== curTgtNode) {
      removedGhostEdges.push({
        ...baseEdge,
        id: ghostId,
        source: curSrcNode,
        target: curTgtNode,
        selectable: false,
        focusable: false,
        data: {
          relationType: baseEdge.data?.relationType ?? 'neutral',
          direction: baseEdge.data?.direction ?? 'bidirectional',
          label: baseEdge.data?.label ?? '',
          reverseLabel: baseEdge.data?.reverseLabel,
          strength: baseEdge.data?.strength ?? 2,
          dashed: true,
        },
      });
    }
  }

  return {
    edgeStatusMap,
    removedGhostEdges,
    items,
    counts: { added, changed, removed },
  };
}
