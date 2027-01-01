import type { AppEcoEdge, AppEcoNode, EntityProfile } from '../types/ecomap';

const GROUP_PAD_X = 32;
const GROUP_PAD_BOTTOM = 32;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ResolveOverlapOptions {
  /** 位置を極力固定したいノードID（中心人物など） */
  pinnedNodeIds?: Set<string>;
}

/**
 * グループ枠のヘッダー高さ＋余裕クリアランスを動的に算出する。
 * サブタイトルや所属バッジの有無に応じて十分な上部余白を確保し、
 * 枠の上部ヘッダーが中のノードと絶対に被らないようにする。
 */
export function getGroupPadTop(groupNode?: AppEcoNode): number {
  if (!groupNode) return 96;
  const hasSecondRow = Boolean(
    groupNode.data.groupSubtitle?.trim() || groupNode.data.affiliationTag?.trim()
  );
  return hasSecondRow ? 104 : 78;
}

/**
 * ノードの実測または推定サイズを取得する（重なり解消・整列用）
 */
export function getEcoNodeDimensions(
  node: AppEcoNode,
  entityMap: Map<string, EntityProfile>
): { width: number; height: number } {
  const { data } = node;
  if (data.kind === 'group') {
    return {
      width: data.groupWidth ?? (Number(node.style?.width) || 640),
      height: data.groupHeight ?? (Number(node.style?.height) || 320),
    };
  }

  if (data.minimized) {
    return {
      width: Math.max(node.measured?.width ?? 0, 232),
      height: Math.max(node.measured?.height ?? 0, 74),
    };
  }

  // 実測値がある場合はそれを信頼（最小幅のみガード）
  if (
    node.measured?.width &&
    node.measured.width > 100 &&
    node.measured?.height &&
    node.measured.height > 60
  ) {
    return {
      width: Math.ceil(node.measured.width),
      height: Math.ceil(node.measured.height),
    };
  }

  const entity = data.entityId ? entityMap.get(data.entityId) : undefined;
  let estHeight = 158;
  if (entity?.ageOrSpec || entity?.genderOrType) estHeight += 30;
  if (entity?.tagline) estHeight += 42;
  if (data.statusNote) estHeight += 46;
  if (data.linkedBoardId) estHeight += 42;

  const customValCount = entity
    ? Object.values(entity.customValues ?? {}).filter(
        (v) => v !== undefined && v !== '' && v !== false
      ).length
    : 0;
  if (customValCount > 0) {
    estHeight += customValCount >= 3 ? 56 : 30;
  }

  return {
    width: 278,
    height: estHeight,
  };
}

/**
 * エッジ上の関係ラベルの表示サイズを推定する
 */
function estimateEdgeLabelBox(edge: AppEcoEdge): { w: number; h: number } {
  const d = edge.data;
  const label = d?.label?.trim() ?? '';
  const rev = d?.reverseLabel?.trim() ?? '';
  const isAsymmetric = d?.direction === 'asymmetric' && Boolean(rev);

  if (!label && !rev) {
    return { w: 64, h: 30 };
  }

  const maxChars = Math.max(label.length, isAsymmetric ? rev.length : 0);
  const w = Math.min(270, Math.max(118, maxChars * 11.5 + 56));
  const h = isAsymmetric ? 62 : 36;
  return { w, h };
}

/**
 * EcoMapCanvas と同じ接続辺ロジックで、2ノード間の実際のエッジ始点・終点・中点を算出する
 */
function computeEdgeGeometry(
  src: Rect,
  tgt: Rect
): { sx: number; sy: number; tx: number; ty: number; mx: number; my: number } {
  const scx = src.x + src.w / 2;
  const scy = src.y + src.h / 2;
  const tcx = tgt.x + tgt.w / 2;
  const tcy = tgt.y + tgt.h / 2;
  const dx = tcx - scx;
  const dy = tcy - scy;

  let sx: number;
  let sy: number;
  let tx: number;
  let ty: number;

  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx >= 0) {
      sx = src.x + src.w;
      sy = scy;
      tx = tgt.x;
      ty = tcy;
    } else {
      sx = src.x;
      sy = scy;
      tx = tgt.x + tgt.w;
      ty = tcy;
    }
  } else {
    if (dy >= 0) {
      sx = scx;
      sy = src.y + src.h;
      tx = tcx;
      ty = tgt.y;
    } else {
      sx = scx;
      sy = src.y;
      tx = tcx;
      ty = tgt.y + tgt.h;
    }
  }

  return {
    sx,
    sy,
    tx,
    ty,
    mx: (sx + tx) / 2,
    my: (sy + ty) / 2,
  };
}

/**
 * 線分 (x1, y1)-(x2, y2) が拡張矩形 (rect ± margin) と交差するか Liang-Barsky 法で正確に判定する
 */
function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: Rect,
  margin = 16
): boolean {
  const minX = rect.x - margin;
  const maxX = rect.x + rect.w + margin;
  const minY = rect.y - margin;
  const maxY = rect.y + rect.h + margin;

  const dx = x2 - x1;
  const dy = y2 - y1;

  let t0 = 0;
  let t1 = 1;

  const p = [-dx, dx, -dy, dy];
  const q = [x1 - minX, maxX - x1, y1 - minY, maxY - y1];

  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-6) {
      if (q[i] < 0) return false;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }

  return t0 <= t1;
}

/**
 * 各グループ枠（group）の位置とサイズを、リンクされている全メンバーノードを
 * ヘッダーと被らずに過不足なく綺麗に包み込むように自動調整する。
 */
export function fitGroupsToLinkedNodes(
  nodes: AppEcoNode[],
  entityMap: Map<string, EntityProfile>,
  targetGroupId?: string
): AppEcoNode[] {
  const membersByGroup = new Map<string, AppEcoNode[]>();
  for (const n of nodes) {
    if (n.data.kind !== 'group' && n.data.linkedGroupId) {
      if (!membersByGroup.has(n.data.linkedGroupId)) {
        membersByGroup.set(n.data.linkedGroupId, []);
      }
      membersByGroup.get(n.data.linkedGroupId)!.push(n);
    }
  }

  return nodes.map((n) => {
    if (n.data.kind !== 'group') return n;
    if (targetGroupId && n.id !== targetGroupId) return n;

    const members = membersByGroup.get(n.id);
    if (!members || members.length === 0) return n;

    const padTop = getGroupPadTop(n);

    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (const m of members) {
      const dim = getEcoNodeDimensions(m, entityMap);
      minX = Math.min(minX, m.position.x);
      minY = Math.min(minY, m.position.y);
      maxX = Math.max(maxX, m.position.x + dim.width);
      maxY = Math.max(maxY, m.position.y + dim.height);
    }

    const x = Math.round(minX - GROUP_PAD_X);
    const y = Math.round(minY - padTop);
    const width = Math.max(300, Math.round(maxX - minX + GROUP_PAD_X * 2));
    const height = Math.max(
      200,
      Math.round(maxY - minY + padTop + GROUP_PAD_BOTTOM)
    );

    return {
      ...n,
      position: { x, y },
      style: { ...n.style, width, height },
      data: {
        ...n.data,
        groupWidth: width,
        groupHeight: height,
      },
    };
  });
}

interface LayoutCluster {
  id: string;
  groupId: string | null;
  groupNode?: AppEcoNode;
  members: AppEcoNode[];
  localOffsets: Map<string, { dx: number; dy: number }>;
  width: number;
  height: number;
}

/**
 * グループ内メンバーを関係ラベルも見やすいローカルグリッドに配置し、
 * クラスタ全体の幅・高さを算出する。
 */
function buildClusterLocalLayout(
  id: string,
  groupId: string | null,
  members: AppEcoNode[],
  entityMap: Map<string, EntityProfile>,
  edges: AppEcoEdge[],
  groupNode?: AppEcoNode,
  maxCols = 2
): LayoutCluster {
  const memberIds = new Set(members.map((m) => m.id));
  let gapX = 56;
  let gapY = 56;
  for (const e of edges) {
    if (memberIds.has(e.source) && memberIds.has(e.target)) {
      const lbl = estimateEdgeLabelBox(e);
      gapX = Math.max(gapX, Math.min(220, Math.round(lbl.w * 0.85 + 36)));
      gapY = Math.max(gapY, Math.min(130, Math.round(lbl.h + 52)));
    }
  }

  const padTop = groupId ? getGroupPadTop(groupNode) : 0;
  const cols =
    members.length <= 2
      ? 1
      : Math.min(maxCols, Math.ceil(Math.sqrt(members.length)));

  const colWidths = new Array<number>(cols).fill(0);
  const rowCount = Math.ceil(members.length / cols);
  const rowHeights = new Array<number>(rowCount).fill(0);

  members.forEach((m, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const dim = getEcoNodeDimensions(m, entityMap);
    colWidths[c] = Math.max(colWidths[c], dim.width);
    rowHeights[r] = Math.max(rowHeights[r], dim.height);
  });

  const colX: number[] = [];
  let curX = groupId ? GROUP_PAD_X : 0;
  for (let c = 0; c < cols; c++) {
    colX.push(curX);
    curX += colWidths[c] + gapX;
  }

  const rowY: number[] = [];
  let curY = padTop;
  for (let r = 0; r < rowCount; r++) {
    rowY.push(curY);
    curY += rowHeights[r] + gapY;
  }

  const localOffsets = new Map<string, { dx: number; dy: number }>();
  members.forEach((m, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    localOffsets.set(m.id, { dx: colX[c], dy: rowY[r] });
  });

  const contentW =
    colWidths.reduce((s, w) => s + w, 0) + Math.max(0, cols - 1) * gapX;
  const contentH =
    rowHeights.reduce((s, h) => s + h, 0) + Math.max(0, rowCount - 1) * gapY;

  return {
    id,
    groupId,
    groupNode,
    members,
    localOffsets,
    width: groupId ? contentW + GROUP_PAD_X * 2 : contentW,
    height: groupId ? contentH + padTop + GROUP_PAD_BOTTOM : contentH,
  };
}

/**
 * 小規模配列の全順列を生成する（グループ内メンバー配置の交差最小化用、n <= 4）
 */
function generatePermutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr];
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const perm of generatePermutations(rest)) {
      result.push([arr[i], ...perm]);
    }
  }
  return result;
}

/**
 * 既存の枠リンク関係からクラスタ一覧（枠付きグループ＋枠外単体ノード）を構築する
 */
function buildGroupClusters(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  maxColsPerGroup = 2,
  excludeNodeIds?: Set<string>
): LayoutCluster[] {
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter(
    (n) => n.data.kind !== 'group' && !excludeNodeIds?.has(n.id)
  );

  const membersByGroup = new Map<string, AppEcoNode[]>();
  const ungrouped: AppEcoNode[] = [];

  for (const n of cardNodes) {
    const gid = n.data.linkedGroupId;
    if (gid && groupNodeMap.has(gid)) {
      if (!membersByGroup.has(gid)) membersByGroup.set(gid, []);
      membersByGroup.get(gid)!.push(n);
    } else {
      ungrouped.push(n);
    }
  }

  const clusters: LayoutCluster[] = [];

  for (const [gid, members] of membersByGroup) {
    const sorted = [...members].sort((a, b) => {
      if (a.data.isFocus && !b.data.isFocus) return -1;
      if (!a.data.isFocus && b.data.isFocus) return 1;
      const ea = a.data.entityId ? entityMap.get(a.data.entityId) : undefined;
      const eb = b.data.entityId ? entityMap.get(b.data.entityId) : undefined;
      return (ea?.name ?? a.data.title ?? '').localeCompare(
        eb?.name ?? b.data.title ?? '',
        'ja'
      );
    });
    clusters.push(
      buildClusterLocalLayout(
        `grp_${gid}`,
        gid,
        sorted,
        entityMap,
        edges,
        groupNodeMap.get(gid),
        maxColsPerGroup
      )
    );
  }

  for (const n of ungrouped) {
    clusters.push(
      buildClusterLocalLayout(
        `single_${n.id}`,
        null,
        [n],
        entityMap,
        edges,
        undefined,
        1
      )
    );
  }

  return clusters;
}

/**
 * 関係図とラベルが最も見やすくなるスマート配置＆被り解消：
 * 1. 各陣営枠内のメンバー配置を、外部接続エッジが同枠内の他ノード（人物・組織）を
 *    貫通・遮蔽しない並び順へ最適化する。
 * 2. 枠ユニット・単体ノード間の重なりを解消しつつ、関係線で結ばれたペア間には
 *    関係ラベル（通常／非対称2段ラベル）が綺麗に収まるクリアランスを確保する。
 * 3. 実際のノード座標ベースで、すべてのエッジ線分およびエッジラベル矩形が
 *    無関係な第3ノード（人物・組織など）に被っていないかを判定し、確実に回避する。
 * 4. 最後に全陣営枠を上部ヘッダーと被らない余白で自動フィットする。
 */
export function resolveEcoNodeOverlaps(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  padding = 60,
  options: ResolveOverlapOptions = {}
): AppEcoNode[] {
  const pinnedNodeIds = options.pinnedNodeIds ?? new Set<string>();
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter((n) => n.data.kind !== 'group');
  if (cardNodes.length <= 1) {
    return fitGroupsToLinkedNodes(nodes, entityMap);
  }

  const posMap = new Map<string, { x: number; y: number }>(
    nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }])
  );
  const dimMap = new Map<string, { width: number; height: number }>(
    cardNodes.map((n) => [n.id, getEcoNodeDimensions(n, entityMap)])
  );

  const membersByGroup = new Map<string, AppEcoNode[]>();
  const ungrouped: AppEcoNode[] = [];
  for (const n of cardNodes) {
    const gid = n.data.linkedGroupId;
    if (gid && groupNodeMap.has(gid)) {
      if (!membersByGroup.has(gid)) membersByGroup.set(gid, []);
      membersByGroup.get(gid)!.push(n);
    } else {
      ungrouped.push(n);
    }
  }

  const nodeToUnit = new Map<string, string>();
  for (const [gid, members] of membersByGroup) {
    for (const m of members) nodeToUnit.set(m.id, gid);
  }
  for (const n of ungrouped) {
    nodeToUnit.set(n.id, n.id);
  }

  // エッジ間の必要ラベル余白を事前集計
  const pairEdgeGap = new Map<string, { gapX: number; gapY: number }>();
  const makePairKey = (a: string, b: string) => (a < b ? `${a}::${b}` : `${b}::${a}`);
  const registerPairGap = (a: string, b: string, gapX: number, gapY: number) => {
    const k = makePairKey(a, b);
    const prev = pairEdgeGap.get(k);
    if (!prev) {
      pairEdgeGap.set(k, { gapX, gapY });
    } else {
      pairEdgeGap.set(k, {
        gapX: Math.max(prev.gapX, gapX),
        gapY: Math.max(prev.gapY, gapY),
      });
    }
  };

  const edgeLabelMap = new Map<string, { w: number; h: number }>();
  for (const e of edges) {
    const lbl = estimateEdgeLabelBox(e);
    edgeLabelMap.set(e.id, lbl);
    registerPairGap(e.source, e.target, lbl.w + 54, lbl.h + 52);
    const ua = nodeToUnit.get(e.source);
    const ub = nodeToUnit.get(e.target);
    if (ua && ub && ua !== ub) {
      registerPairGap(ua, ub, lbl.w + 64, lbl.h + 58);
    }
  }

  // 1. 各陣営枠内のメンバー配置を「エッジが他メンバーを遮らない」並びへ最適化
  for (const [gid, members] of membersByGroup) {
    if (members.length <= 1) continue;

    // ピン留めされた中心人物を含むグループは、中心人物の位置が動かないようにローカル配置を維持
    const hasPinned = members.some((m) => pinnedNodeIds.has(m.id));
    if (hasPinned) continue;

    const groupCenterX =
      members.reduce(
        (s, m) => s + posMap.get(m.id)!.x + dimMap.get(m.id)!.width / 2,
        0
      ) / members.length;
    const groupCenterY =
      members.reduce(
        (s, m) => s + posMap.get(m.id)!.y + dimMap.get(m.id)!.height / 2,
        0
      ) / members.length;

    const memberIdSet = new Set(members.map((m) => m.id));
    const relevantEdges = edges.filter(
      (e) => memberIdSet.has(e.source) || memberIdSet.has(e.target)
    );

    const evaluateOrder = (ordered: AppEcoNode[]): {
      score: number;
      cluster: LayoutCluster;
      originX: number;
      originY: number;
    } => {
      const cluster = buildClusterLocalLayout(
        `inner_${gid}`,
        gid,
        ordered,
        entityMap,
        edges,
        groupNodeMap.get(gid),
        2
      );
      const originX = groupCenterX - cluster.width / 2;
      const originY = groupCenterY - cluster.height / 2;

      const testRects = new Map<string, Rect>();
      for (const m of ordered) {
        const off = cluster.localOffsets.get(m.id)!;
        const dim = dimMap.get(m.id)!;
        testRects.set(m.id, {
          x: originX + off.dx,
          y: originY + off.dy,
          w: dim.width,
          h: dim.height,
        });
      }

      let score = 0;
      for (const e of relevantEdges) {
        const srcRect =
          testRects.get(e.source) ??
          (posMap.has(e.source) && dimMap.has(e.source)
            ? {
                x: posMap.get(e.source)!.x,
                y: posMap.get(e.source)!.y,
                w: dimMap.get(e.source)!.width,
                h: dimMap.get(e.source)!.height,
              }
            : null);
        const tgtRect =
          testRects.get(e.target) ??
          (posMap.has(e.target) && dimMap.has(e.target)
            ? {
                x: posMap.get(e.target)!.x,
                y: posMap.get(e.target)!.y,
                w: dimMap.get(e.target)!.width,
                h: dimMap.get(e.target)!.height,
              }
            : null);
        if (!srcRect || !tgtRect) continue;

        const geom = computeEdgeGeometry(srcRect, tgtRect);
        const lbl = edgeLabelMap.get(e.id) ?? { w: 120, h: 36 };
        const dist = Math.hypot(geom.tx - geom.sx, geom.ty - geom.sy);
        score += dist * 0.08;

        // グループ内の他メンバーに線分やラベルが被る場合は重いペナルティ
        for (const other of ordered) {
          if (other.id === e.source || other.id === e.target) continue;
          const oRect = testRects.get(other.id)!;
          if (
            segmentIntersectsRect(geom.sx, geom.sy, geom.tx, geom.ty, oRect, 18)
          ) {
            score += 5000;
          }
          const lblOverlapX =
            oRect.w / 2 + lbl.w / 2 + 12 - Math.abs(oRect.x + oRect.w / 2 - geom.mx);
          const lblOverlapY =
            oRect.h / 2 + lbl.h / 2 + 12 - Math.abs(oRect.y + oRect.h / 2 - geom.my);
          if (lblOverlapX > 0 && lblOverlapY > 0) {
            score += 4000;
          }
        }
      }

      return { score, cluster, originX, originY };
    };

    let best: ReturnType<typeof evaluateOrder> | null = null;

    if (members.length <= 4) {
      // 4人以下は全順列からエッジ遮蔽・距離コスト最小を厳密選択
      for (const perm of generatePermutations(members)) {
        const res = evaluateOrder(perm);
        if (!best || res.score < best.score) {
          best = res;
        }
      }
    } else {
      // 5人以上は外部引力順で初期配置
      const extPull = new Map<string, { x: number; y: number }>();
      for (const m of members) {
        let sx = 0;
        let sy = 0;
        let cnt = 0;
        for (const e of edges) {
          const otherId =
            e.source === m.id ? e.target : e.target === m.id ? e.source : null;
          if (!otherId || nodeToUnit.get(otherId) === gid) continue;
          const op = posMap.get(otherId);
          const od = dimMap.get(otherId);
          if (op && od) {
            sx += op.x + od.width / 2;
            sy += op.y + od.height / 2;
            cnt += 1;
          }
        }
        if (cnt > 0) {
          extPull.set(m.id, { x: sx / cnt, y: sy / cnt });
        } else {
          const mp = posMap.get(m.id)!;
          const md = dimMap.get(m.id)!;
          extPull.set(m.id, { x: mp.x + md.width / 2, y: mp.y + md.height / 2 });
        }
      }
      const ordered = [...members].sort((a, b) => {
        const pa = extPull.get(a.id)!;
        const pb = extPull.get(b.id)!;
        if (Math.abs(pa.x - pb.x) > 80) return pa.x - pb.x;
        return pa.y - pb.y;
      });
      best = evaluateOrder(ordered);
    }

    if (best) {
      for (const m of best.cluster.members) {
        const off = best.cluster.localOffsets.get(m.id)!;
        posMap.set(m.id, {
          x: Math.round(best.originX + off.dx),
          y: Math.round(best.originY + off.dy),
        });
      }
    }
  }

  // 2. ユニット（枠ブロック＋枠外単体ノード）を構築
  interface UnitRect {
    id: string;
    groupId: string | null;
    memberIds: string[];
    pinned: boolean;
    origX: number;
    origY: number;
    x: number;
    y: number;
    w: number;
    h: number;
  }

  const units: UnitRect[] = [];
  for (const [gid, members] of membersByGroup) {
    const padTop = getGroupPadTop(groupNodeMap.get(gid));
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const m of members) {
      const p = posMap.get(m.id)!;
      const dim = dimMap.get(m.id)!;
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + dim.width);
      maxY = Math.max(maxY, p.y + dim.height);
    }
    const ux = minX - GROUP_PAD_X;
    const uy = minY - padTop;
    units.push({
      id: gid,
      groupId: gid,
      memberIds: members.map((m) => m.id),
      pinned: members.some((m) => pinnedNodeIds.has(m.id)),
      origX: ux,
      origY: uy,
      x: ux,
      y: uy,
      w: maxX - minX + GROUP_PAD_X * 2,
      h: maxY - minY + padTop + GROUP_PAD_BOTTOM,
    });
  }

  for (const n of ungrouped) {
    const p = posMap.get(n.id)!;
    const dim = dimMap.get(n.id)!;
    units.push({
      id: n.id,
      groupId: null,
      memberIds: [n.id],
      pinned: pinnedNodeIds.has(n.id),
      origX: p.x,
      origY: p.y,
      x: p.x,
      y: p.y,
      w: dim.width,
      h: dim.height,
    });
  }

  const unitMap = new Map(units.map((u) => [u.id, u]));

  // 各ノードの現在のグローバル矩形を取得するヘルパー
  const getLiveNodeRect = (nodeId: string): Rect | null => {
    const uId = nodeToUnit.get(nodeId);
    if (!uId) return null;
    const u = unitMap.get(uId);
    const p = posMap.get(nodeId);
    const dim = dimMap.get(nodeId);
    if (!u || !p || !dim) return null;
    return {
      x: p.x + (u.x - u.origX),
      y: p.y + (u.y - u.origY),
      w: dim.width,
      h: dim.height,
    };
  };

  // ユニット間エッジ（引き寄せ用）
  const unitEdges: {
    uA: UnitRect;
    uB: UnitRect;
    lblW: number;
    lblH: number;
  }[] = [];
  const seenUnitPairs = new Set<string>();
  for (const e of edges) {
    const uaId = nodeToUnit.get(e.source);
    const ubId = nodeToUnit.get(e.target);
    if (!uaId || !ubId || uaId === ubId) continue;
    const pk = makePairKey(uaId, ubId);
    const gap = pairEdgeGap.get(pk)!;
    if (!seenUnitPairs.has(pk)) {
      seenUnitPairs.add(pk);
      const uA = unitMap.get(uaId);
      const uB = unitMap.get(ubId);
      if (uA && uB) {
        unitEdges.push({ uA, uB, lblW: gap.gapX, lblH: gap.gapY });
      }
    }
  }

  // 3. 反復最適化：
  //    (a) ユニット間の重なり解消＋エッジラベル表示スペース確保
  //    (b) 序盤のみ：極端に遠すぎる接続ペアを緩やかに引き寄せ
  //    (c) 実ノード座標ベースで「エッジ線分 & ラベル矩形」が第3ノードに被るのを確実に回避
  const MAX_ITERS = 110;
  for (let iter = 0; iter < MAX_ITERS; iter++) {
    let moved = false;

    // (a) ペアごとの重なり＆ラベル空間確保
    for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        const a = units[i];
        const b = units[j];
        const acx = a.x + a.w / 2;
        const acy = a.y + a.h / 2;
        const bcx = b.x + b.w / 2;
        const bcy = b.y + b.h / 2;

        let dx = bcx - acx;
        let dy = bcy - acy;
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
          dx = (j - i) * 8;
          dy = 4;
        }

        const edgeReq = pairEdgeGap.get(makePairKey(a.id, b.id));
        const padX = edgeReq ? Math.max(padding, edgeReq.gapX) : padding;
        const padY = edgeReq ? Math.max(padding, edgeReq.gapY) : padding;

        const overlapX = (a.w + b.w) / 2 + padX - Math.abs(dx);
        const overlapY = (a.h + b.h) / 2 + padY - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          const weightA = a.pinned && !b.pinned ? 0 : !a.pinned && b.pinned ? 1 : 0.5;
          const weightB = 1 - weightA;

          if (overlapX <= overlapY) {
            const push = overlapX + 1;
            const sign = dx >= 0 ? 1 : -1;
            a.x -= sign * push * weightA;
            b.x += sign * push * weightB;
          } else {
            const push = overlapY + 1;
            const sign = dy >= 0 ? 1 : -1;
            a.y -= sign * push * weightA;
            b.y += sign * push * weightB;
          }
        }
      }
    }

    // (b) 序盤のみ：極端に離れすぎた接続ペアだけを緩やかに引き寄せる
    if (iter < 22) {
      for (const ue of unitEdges) {
        const { uA, uB, lblW, lblH } = ue;
        const dx = uB.x + uB.w / 2 - (uA.x + uA.w / 2);
        const dy = uB.y + uB.h / 2 - (uA.y + uA.h / 2);
        const gapX = Math.abs(dx) - (uA.w + uB.w) / 2;
        const gapY = Math.abs(dy) - (uA.h + uB.h) / 2;
        const maxIdealX = lblW + 320;
        const maxIdealY = lblH + 280;
        const wA = uA.pinned && !uB.pinned ? 0 : !uA.pinned && uB.pinned ? 1 : 0.5;
        const wB = 1 - wA;
        if (gapX > maxIdealX) {
          const pull = (gapX - maxIdealX) * 0.05;
          const sign = dx >= 0 ? 1 : -1;
          uA.x += sign * pull * wA;
          uB.x -= sign * pull * wB;
          moved = true;
        }
        if (gapY > maxIdealY) {
          const pull = (gapY - maxIdealY) * 0.05;
          const sign = dy >= 0 ? 1 : -1;
          uA.y += sign * pull * wA;
          uB.y -= sign * pull * wB;
          moved = true;
        }
      }
    }

    // (c) 実際のノード単位で「エッジ線分 & ラベル矩形」が第3ノードに被るのを回避
    if (iter >= 4 && iter < 98) {
      for (const e of edges) {
        const srcRect = getLiveNodeRect(e.source);
        const tgtRect = getLiveNodeRect(e.target);
        if (!srcRect || !tgtRect) continue;

        const srcUnitId = nodeToUnit.get(e.source);
        const tgtUnitId = nodeToUnit.get(e.target);
        const geom = computeEdgeGeometry(srcRect, tgtRect);
        const lbl = edgeLabelMap.get(e.id) ?? { w: 120, h: 36 };
        const halfLW = lbl.w / 2;
        const halfLH = lbl.h / 2;

        const edx = geom.tx - geom.sx;
        const edy = geom.ty - geom.sy;
        const elen = Math.hypot(edx, edy) || 1;
        const nx = -edy / elen;
        const ny = edx / elen;

        for (const otherNode of cardNodes) {
          if (otherNode.id === e.source || otherNode.id === e.target) continue;
          const otherUnitId = nodeToUnit.get(otherNode.id);
          if (!otherUnitId) continue;
          // 端点と同じユニット内の干渉はステップ1で最適化済みなのでユニット移動はしない
          if (otherUnitId === srcUnitId || otherUnitId === tgtUnitId) continue;

          const oRect = getLiveNodeRect(otherNode.id);
          if (!oRect) continue;

          const ocx = oRect.x + oRect.w / 2;
          const ocy = oRect.y + oRect.h / 2;

          const hitsSegment = segmentIntersectsRect(
            geom.sx,
            geom.sy,
            geom.tx,
            geom.ty,
            oRect,
            24
          );

          const ovLabelX = oRect.w / 2 + halfLW + 20 - Math.abs(ocx - geom.mx);
          const ovLabelY = oRect.h / 2 + halfLH + 20 - Math.abs(ocy - geom.my);
          const hitsLabel = ovLabelX > 0 && ovLabelY > 0;

          if (!hitsSegment && !hitsLabel) continue;

          const otherUnit = unitMap.get(otherUnitId)!;
          // 線分に対する法線方向のどちら側に otherNode の中心があるか
          const signedDist = (ocx - geom.sx) * nx + (ocy - geom.sy) * ny;
          const side = signedDist >= 0 ? 1 : -1;

          // 押し出し量：線分貫通時はしっかり回避、ラベル干渉時は重なり量に応じて押し出し
          const segPush = hitsSegment
            ? Math.max(
                12,
                (Math.abs(nx) * oRect.w + Math.abs(ny) * oRect.h) * 0.22 + 8
              )
            : 0;
          const lblPush = hitsLabel ? Math.min(ovLabelX, ovLabelY) * 0.45 + 6 : 0;
          const push = Math.min(46, Math.max(segPush, lblPush));

          if (!otherUnit.pinned) {
            otherUnit.x += nx * side * push;
            otherUnit.y += ny * side * push;
            moved = true;
          } else {
            // 中心人物などピン留めユニットがエッジに被られた場合は、端点側を反対方向へそっと逃がす
            const uSrc = srcUnitId ? unitMap.get(srcUnitId) : undefined;
            const uTgt = tgtUnitId ? unitMap.get(tgtUnitId) : undefined;
            if (uSrc && !uSrc.pinned) {
              uSrc.x -= nx * side * push * 0.6;
              uSrc.y -= ny * side * push * 0.6;
              moved = true;
            }
            if (uTgt && !uTgt.pinned) {
              uTgt.x -= nx * side * push * 0.6;
              uTgt.y -= ny * side * push * 0.6;
              moved = true;
            }
          }
        }
      }
    }

    if (!moved && iter > 25) break;
  }

  // 左上オフセット補正（ピン留めノードがない場合のみ）
  let shiftX = 0;
  let shiftY = 0;
  if (pinnedNodeIds.size === 0) {
    const minUnitX = Math.min(...units.map((u) => u.x));
    const minUnitY = Math.min(...units.map((u) => u.y));
    shiftX = minUnitX < 48 ? 48 - minUnitX : 0;
    shiftY = minUnitY < 48 ? 48 - minUnitY : 0;
  }

  for (const u of units) {
    const dx = Math.round(u.x - u.origX + shiftX);
    const dy = Math.round(u.y - u.origY + shiftY);
    for (const mid of u.memberIds) {
      const p = posMap.get(mid)!;
      posMap.set(mid, { x: p.x + dx, y: p.y + dy });
    }
  }

  const updated = nodes.map((n) => {
    if (n.data.kind === 'group') return n;
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  return fitGroupsToLinkedNodes(updated, entityMap);
}

/**
 * エコマップ標準「中心人物・放射レイアウト」：
 * - 中心人物（isFocus、なければ指定ID・最多接続ノード）をキャンバス中央に単独固定配置する。
 * - 直接つながる要素（第1リング）を中心人物の周囲に均等かつラベルが読める半径で放射配置する。
 * - 2ホップ以降の要素（第2リング以降）は接続先の親ノードの延長線上の外側に配置し、
 *   中心人物や他ノードの上を関係線が横切るのを防ぐ。
 */
export function computeRadialEcoLayout(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  preferredCenterId?: string | null
): AppEcoNode[] {
  const cardNodes = nodes.filter((n) => n.data.kind !== 'group');
  if (cardNodes.length === 0) return nodes;

  // 1. 中心人物ノードを決定
  const nodeDegree = new Map<string, number>();
  const nodeNeighbors = new Map<string, Set<string>>();
  for (const n of cardNodes) {
    nodeDegree.set(n.id, 0);
    nodeNeighbors.set(n.id, new Set());
  }
  for (const e of edges) {
    if (nodeNeighbors.has(e.source) && nodeNeighbors.has(e.target) && e.source !== e.target) {
      nodeNeighbors.get(e.source)!.add(e.target);
      nodeNeighbors.get(e.target)!.add(e.source);
      nodeDegree.set(e.source, (nodeDegree.get(e.source) ?? 0) + 1);
      nodeDegree.set(e.target, (nodeDegree.get(e.target) ?? 0) + 1);
    }
  }

  const focusNode =
    cardNodes.find((n) => n.data.isFocus) ??
    (preferredCenterId
      ? cardNodes.find((n) => n.id === preferredCenterId)
      : undefined) ??
    [...cardNodes].sort(
      (a, b) => (nodeDegree.get(b.id) ?? 0) - (nodeDegree.get(a.id) ?? 0)
    )[0];

  const focusDim = getEcoNodeDimensions(focusNode, entityMap);
  const centerX = 900;
  const centerY = 620;
  const posMap = new Map<string, { x: number; y: number }>();

  // 中心人物を文字通りど真ん中に配置
  posMap.set(focusNode.id, {
    x: Math.round(centerX - focusDim.width / 2),
    y: Math.round(centerY - focusDim.height / 2),
  });

  if (cardNodes.length === 1) {
    const placed = nodes.map((n) => {
      const p = posMap.get(n.id);
      return p ? { ...n, position: p } : n;
    });
    return fitGroupsToLinkedNodes(placed, entityMap);
  }

  // 2. 中心人物以外のノードをクラスタ化（中心人物と同じグループ枠のメンバーは個別ノードとして周囲に配置し、中心人物が中央に居続けられるようにする）
  const focusGroupId = focusNode.data.linkedGroupId;
  const outerNodes = nodes.map((n) => {
    if (
      focusGroupId &&
      n.data.kind !== 'group' &&
      n.id !== focusNode.id &&
      n.data.linkedGroupId === focusGroupId
    ) {
      // 計算上のみ単独クラスタ扱い（元の linkedGroupId データ自体は維持する）
      return { ...n, data: { ...n.data, linkedGroupId: undefined } };
    }
    return n;
  });

  const clusters = buildGroupClusters(
    outerNodes,
    edges,
    entityMap,
    2,
    new Set([focusNode.id])
  );

  const nodeToCluster = new Map<string, string>();
  for (const c of clusters) {
    for (const m of c.members) {
      nodeToCluster.set(m.id, c.id);
    }
  }

  // クラスタ間の隣接グラフ（中心人物は 'CENTER' として扱う）
  const CENTER_KEY = '__CENTER__';
  const clusterNeighbors = new Map<string, Set<string>>();
  clusterNeighbors.set(CENTER_KEY, new Set());
  for (const c of clusters) {
    clusterNeighbors.set(c.id, new Set());
  }

  let maxLabelWidth = 140;
  for (const e of edges) {
    const lbl = estimateEdgeLabelBox(e);
    maxLabelWidth = Math.max(maxLabelWidth, lbl.w);
    const cs =
      e.source === focusNode.id ? CENTER_KEY : nodeToCluster.get(e.source);
    const ct =
      e.target === focusNode.id ? CENTER_KEY : nodeToCluster.get(e.target);
    if (cs && ct && cs !== ct) {
      clusterNeighbors.get(cs)!.add(ct);
      clusterNeighbors.get(ct)!.add(cs);
    }
  }

  // 中心人物と同じグループ枠のメンバーも Ring 1 扱いにしてすぐ近くにまとめる
  const sameGroupClusterIds = new Set<string>();
  if (focusGroupId) {
    for (const c of clusters) {
      if (
        c.members.some((m) => {
          const orig = cardNodes.find((x) => x.id === m.id);
          return orig?.data.linkedGroupId === focusGroupId;
        })
      ) {
        sameGroupClusterIds.add(c.id);
        clusterNeighbors.get(CENTER_KEY)!.add(c.id);
        clusterNeighbors.get(c.id)!.add(CENTER_KEY);
      }
    }
  }

  // 3. BFS で各クラスタのリング距離を算出
  const ringMap = new Map<string, number>();
  ringMap.set(CENTER_KEY, 0);
  const queue = [CENTER_KEY];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const dist = ringMap.get(curr) ?? 0;
    for (const nxt of clusterNeighbors.get(curr) ?? []) {
      if (!ringMap.has(nxt)) {
        ringMap.set(nxt, dist + 1);
        queue.push(nxt);
      }
    }
  }
  const maxConnectedRing = Math.max(1, ...Array.from(ringMap.values()));
  for (const c of clusters) {
    if (!ringMap.has(c.id)) {
      ringMap.set(c.id, maxConnectedRing + 1);
    }
  }

  const rings = new Map<number, LayoutCluster[]>();
  for (const c of clusters) {
    const r = ringMap.get(c.id) ?? 1;
    if (!rings.has(r)) rings.set(r, []);
    rings.get(r)!.push(c);
  }

  const placeClusterAt = (c: LayoutCluster, cx: number, cy: number) => {
    const originX = cx - c.width / 2;
    const originY = cy - c.height / 2;
    for (const m of c.members) {
      const off = c.localOffsets.get(m.id)!;
      posMap.set(m.id, {
        x: Math.round(originX + off.dx),
        y: Math.round(originY + off.dy),
      });
    }
  };

  // 各クラスタの配置角度を記録（外側リングを親の延長線上に置くため）
  const clusterAngle = new Map<string, number>();
  let prevOuterRadius = Math.hypot(focusDim.width, focusDim.height) / 2;

  const sortedRingKeys = Array.from(rings.keys()).sort((a, b) => a - b);
  for (const rKey of sortedRingKeys) {
    const ringClusters = rings.get(rKey)!;

    // 同じ所属・同グループ枠のメンバーが隣り合うようにソート
    if (rKey === 1) {
      ringClusters.sort((a, b) => {
        const aSame = sameGroupClusterIds.has(a.id) ? 0 : 1;
        const bSame = sameGroupClusterIds.has(b.id) ? 0 : 1;
        if (aSame !== bSame) return aSame - bSame;

        const aAff =
          a.groupNode?.data.affiliationTag ??
          (a.members[0]?.data.entityId
            ? entityMap.get(a.members[0].data.entityId)?.affiliation
            : '') ??
          '';
        const bAff =
          b.groupNode?.data.affiliationTag ??
          (b.members[0]?.data.entityId
            ? entityMap.get(b.members[0].data.entityId)?.affiliation
            : '') ??
          '';
        return aAff.localeCompare(bAff, 'ja');
      });
    }

    const maxHalfDiag = Math.max(
      ...ringClusters.map((c) => Math.hypot(c.width, c.height) / 2)
    );
    const totalArc = ringClusters.reduce(
      (sum, c) => sum + Math.max(c.width, c.height) + 150,
      0
    );
    const labelClearance = Math.min(220, Math.round(maxLabelWidth * 0.8 + 75));
    const radius = Math.max(
      prevOuterRadius + maxHalfDiag + labelClearance,
      totalArc / (2 * Math.PI),
      rKey === 1 ? 450 : prevOuterRadius + 380
    );
    prevOuterRadius = radius + maxHalfDiag * 0.65;

    if (rKey === 1) {
      // 第1リングは均等放射配置（上部 -90度 から時計回り）
      ringClusters.forEach((c, i) => {
        const angle = (2 * Math.PI * i) / ringClusters.length - Math.PI / 2;
        clusterAngle.set(c.id, angle);
        placeClusterAt(
          c,
          centerX + radius * Math.cos(angle),
          centerY + radius * Math.sin(angle)
        );
      });
    } else {
      // 第2リング以降は接続先の内側クラスタの平均角度の延長線上に配置
      const desiredAngles = ringClusters.map((c, idx) => {
        const parentAngles: number[] = [];
        for (const nb of clusterNeighbors.get(c.id) ?? []) {
          if ((ringMap.get(nb) ?? 99) < rKey && clusterAngle.has(nb)) {
            parentAngles.push(clusterAngle.get(nb)!);
          }
        }
        let angle: number;
        if (parentAngles.length > 0) {
          const sx = parentAngles.reduce((s, a) => s + Math.cos(a), 0);
          const sy = parentAngles.reduce((s, a) => s + Math.sin(a), 0);
          angle = Math.atan2(sy, sx);
        } else {
          angle = (2 * Math.PI * idx) / ringClusters.length - Math.PI / 2;
        }
        return { c, angle };
      });

      // 角度順にソートし、近すぎるクラスタ同士は最小角度間隔を確保して重なりを防ぐ
      desiredAngles.sort((a, b) => a.angle - b.angle);
      const minAngleGap = Math.min(
        (2 * Math.PI) / Math.max(ringClusters.length, 3),
        (Math.max(...ringClusters.map((c) => Math.max(c.width, c.height))) + 110) /
          radius
      );

      for (let i = 1; i < desiredAngles.length; i++) {
        if (desiredAngles[i].angle - desiredAngles[i - 1].angle < minAngleGap) {
          desiredAngles[i].angle = desiredAngles[i - 1].angle + minAngleGap;
        }
      }

      for (const item of desiredAngles) {
        clusterAngle.set(item.c.id, item.angle);
        placeClusterAt(
          item.c,
          centerX + radius * Math.cos(item.angle),
          centerY + radius * Math.sin(item.angle)
        );
      }
    }
  }

  const placed = nodes.map((n) => {
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  // 中心人物を中央に固定したまま、微細な重なり・エッジ干渉を解消
  return resolveEcoNodeOverlaps(placed, edges, entityMap, 60, {
    pinnedNodeIds: new Set([focusNode.id]),
  });
}

/**
 * 円形レイアウト（枠リンク完全維持＋ラベル空間確保）
 */
export function computeCircleEcoLayout(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>
): AppEcoNode[] {
  const cardNodes = nodes.filter((n) => n.data.kind !== 'group');
  if (cardNodes.length === 0) return nodes;

  const clusters = buildGroupClusters(nodes, edges, entityMap, 2);
  const totalArc = clusters.reduce(
    (sum, c) => sum + Math.max(c.width, c.height) + 160,
    0
  );
  const radius = Math.max(380, totalArc / (2 * Math.PI));
  const cx = radius + 360;
  const cy = radius + 260;

  const posMap = new Map<string, { x: number; y: number }>();
  clusters.forEach((c, i) => {
    const angle = (2 * Math.PI * i) / clusters.length - Math.PI / 2;
    const ox = cx + radius * Math.cos(angle) - c.width / 2;
    const oy = cy + radius * Math.sin(angle) - c.height / 2;
    for (const m of c.members) {
      const off = c.localOffsets.get(m.id)!;
      posMap.set(m.id, {
        x: Math.round(ox + off.dx),
        y: Math.round(oy + off.dy),
      });
    }
  });

  const placed = nodes.map((n) => {
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  return resolveEcoNodeOverlaps(placed, edges, entityMap, 60);
}

/**
 * 陣営・枠別クラスタ整列（枠リンク完全維持＋ラベル空間確保）
 */
export function computeAffiliationGridLayout(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>
): AppEcoNode[] {
  const cardNodes = nodes.filter((n) => n.data.kind !== 'group');
  if (cardNodes.length === 0) return nodes;

  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const membersByGroup = new Map<string, AppEcoNode[]>();
  const ungroupedByAff = new Map<string, AppEcoNode[]>();

  for (const n of cardNodes) {
    const gid = n.data.linkedGroupId;
    if (gid && groupNodeMap.has(gid)) {
      if (!membersByGroup.has(gid)) membersByGroup.set(gid, []);
      membersByGroup.get(gid)!.push(n);
    } else {
      const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
      const key = ent?.affiliation?.trim() || '未分類・個人';
      if (!ungroupedByAff.has(key)) ungroupedByAff.set(key, []);
      ungroupedByAff.get(key)!.push(n);
    }
  }

  const clusters: LayoutCluster[] = [];
  for (const [gid, members] of membersByGroup) {
    clusters.push(
      buildClusterLocalLayout(
        `grp_${gid}`,
        gid,
        members,
        entityMap,
        edges,
        groupNodeMap.get(gid),
        2
      )
    );
  }
  for (const [aff, members] of ungroupedByAff) {
    clusters.push(
      buildClusterLocalLayout(
        `aff_${aff}`,
        null,
        members,
        entityMap,
        edges,
        undefined,
        1
      )
    );
  }

  const posMap = new Map<string, { x: number; y: number }>();
  let curX = 60;
  const startY = 60;
  const colGap = 180;

  for (const c of clusters) {
    for (const m of c.members) {
      const off = c.localOffsets.get(m.id)!;
      posMap.set(m.id, {
        x: Math.round(curX + off.dx),
        y: Math.round(startY + off.dy),
      });
    }
    curX += c.width + colGap;
  }

  const placed = nodes.map((n) => {
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  return fitGroupsToLinkedNodes(placed, entityMap);
}
