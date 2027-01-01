import type {
  AppEcoEdge,
  AppEcoNode,
  EcoLayoutMode,
  EntityProfile,
} from '../types/ecomap';
import {
  getEntityAffiliations,
  getNodeLinkedGroupIds,
  getPrimaryAffiliation,
} from './affiliations';

function getPrimaryValidGroupId(
  node: AppEcoNode,
  groupNodeMap: Map<string, AppEcoNode>
): string | undefined {
  return getNodeLinkedGroupIds(node.data).find((gid) => groupNodeMap.has(gid));
}

const GROUP_PAD_X = 20;
const GROUP_PAD_BOTTOM = 20;
export const DEFAULT_OVERLAP_PADDING = 28;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ResolveOverlapOptions {
  /** 位置を極力固定したいノードID（中心人物など） */
  pinnedNodeIds?: Set<string>;
  /** 現在の配置ルール（配置ボタン押下後はそのルールに則って被り解消を行う） */
  layoutMode?: EcoLayoutMode;
  /** 放射レイアウト時の中心ノードID */
  focusNodeId?: string | null;
}

/**
 * グループ枠のヘッダー高さ＋最小限の余裕クリアランスを動的に算出する。
 * サブタイトルや所属バッジの有無に応じて上部余白を確保し、
 * 枠の上部ヘッダーが中のノードと被らないようにしつつ過剰な余白を抑える。
 */
export function getGroupPadTop(groupNode?: AppEcoNode): number {
  if (!groupNode) return 62;
  const hasSecondRow = Boolean(
    groupNode.data.groupSubtitle?.trim() || groupNode.data.affiliationTag?.trim()
  );
  return hasSecondRow ? 78 : 56;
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
    if (data.groupCollapsed) {
      return { width: 250, height: 86 };
    }
    return {
      width: data.groupWidth ?? (Number(node.style?.width) || 640),
      height: data.groupHeight ?? (Number(node.style?.height) || 320),
    };
  }

  if (data.minimized) {
    const mw = node.measured?.width;
    const mh = node.measured?.height;
    if (data.kind === 'character') {
      // 最小化人物ノードは w-[116px]。展開時(274px)やコンパクトズーム時(240px)の古い実測値を除外
      if (mw && mw > 40 && mw <= 150 && mh && mh > 30 && mh <= 170) {
        return { width: Math.ceil(mw), height: Math.ceil(mh) };
      }
      return { width: 116, height: 108 };
    }
    // 最小化非人物ノードは min-w-[128px] max-w-[176px]
    if (mw && mw >= 100 && mw <= 200 && mh && mh >= 34 && mh <= 130) {
      return { width: Math.ceil(mw), height: Math.ceil(mh) };
    }
    return { width: 160, height: 68 };
  }

  // 通常カードは w-[274px] 固定。
  // コンパクトズーム時(w-[240px], h~82px)や最小化直後の古い実測値(w~116px)を誤って採用しないよう厳格にガードする
  if (
    node.measured?.width &&
    node.measured.width >= 260 &&
    node.measured?.height &&
    node.measured.height >= 110
  ) {
    return {
      width: Math.ceil(node.measured.width),
      height: Math.ceil(node.measured.height),
    };
  }

  const entity = data.entityId ? entityMap.get(data.entityId) : undefined;
  let estHeight = 168;
  if (entity?.role) estHeight += 20;
  if (getEntityAffiliations(entity).length >= 2) estHeight += 28;
  if (entity?.ageOrSpec || entity?.genderOrType) estHeight += 30;
  if (entity?.tagline) estHeight += 44;
  if (data.statusNote) estHeight += 48;
  if (data.linkedBoardId) estHeight += 42;

  const customValCount = entity
    ? Object.values(entity.customValues ?? {}).filter(
        (v) => v !== undefined && v !== '' && v !== false
      ).length
    : 0;
  if (customValCount > 0) {
    estHeight += customValCount >= 3 ? 58 : 32;
  }

  return {
    width: 278,
    height: estHeight,
  };
}

/**
 * エッジ上の関係ラベルの表示サイズを推定する。
 * ラベルが無いエッジには余分なスペースを要求しない（0x0）。
 */
function estimateEdgeLabelBox(edge: AppEcoEdge): { w: number; h: number } {
  const d = edge.data;
  const label = d?.label?.trim() ?? '';
  const rev = d?.reverseLabel?.trim() ?? '';
  const isAsymmetric = d?.direction === 'asymmetric' && Boolean(rev);

  if (!label && !isAsymmetric) {
    return { w: 0, h: 0 };
  }

  const maxChars = Math.max(label.length, isAsymmetric ? rev.length : 0);
  const w = Math.min(200, Math.max(72, Math.round(maxChars * 9.5 + 28)));
  const h = isAsymmetric ? 46 : 26;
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
  const halfW = (src.w + tgt.w) / 2;
  const halfH = (src.h + tgt.h) / 2;
  const nx = halfW > 0 ? Math.abs(dx) / halfW : Math.abs(dx);
  const ny = halfH > 0 ? Math.abs(dy) / halfH : Math.abs(dy);

  let sx: number;
  let sy: number;
  let tx: number;
  let ty: number;

  if (nx >= ny) {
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
  margin = 10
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
    if (n.data.kind !== 'group') {
      for (const gid of getNodeLinkedGroupIds(n.data)) {
        if (!membersByGroup.has(gid)) {
          membersByGroup.set(gid, []);
        }
        membersByGroup.get(gid)!.push(n);
      }
    }
  }

  return nodes.map((n) => {
    if (n.data.kind !== 'group') return n;
    if (n.data.groupCollapsed) return n;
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
    const width = Math.max(280, Math.round(maxX - minX + GROUP_PAD_X * 2));
    const height = Math.max(
      180,
      Math.round(maxY - minY + padTop + GROUP_PAD_BOTTOM)
    );

    if (
      n.position.x === x &&
      n.position.y === y &&
      n.data.groupWidth === width &&
      n.data.groupHeight === height &&
      Number(n.style?.width) === width &&
      Number(n.style?.height) === height
    ) {
      return n;
    }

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
  isStandaloneGroup?: boolean;
  members: AppEcoNode[];
  localOffsets: Map<string, { dx: number; dy: number }>;
  width: number;
  height: number;
}

/**
 * 折りたたまれているグループ枠とその配下（非表示）メンバーを抽出する
 */
function getCollapsedGroupInfo(nodes: AppEcoNode[]): {
  collapsedGroupIds: Set<string>;
  hiddenByCollapsedGroup: Map<string, string>;
  collapsedMembers: Map<string, AppEcoNode[]>;
} {
  const collapsedGroupIds = new Set<string>();
  for (const n of nodes) {
    if (n.data.kind === 'group' && n.data.groupCollapsed) {
      collapsedGroupIds.add(n.id);
    }
  }
  const hiddenByCollapsedGroup = new Map<string, string>();
  const collapsedMembers = new Map<string, AppEcoNode[]>();
  if (collapsedGroupIds.size > 0) {
    for (const n of nodes) {
      if (n.data.kind !== 'group') {
        const gid = getNodeLinkedGroupIds(n.data).find((id) =>
          collapsedGroupIds.has(id)
        );
        if (gid) {
          hiddenByCollapsedGroup.set(n.id, gid);
          if (!collapsedMembers.has(gid)) collapsedMembers.set(gid, []);
          collapsedMembers.get(gid)!.push(n);
        }
      }
    }
  }
  return { collapsedGroupIds, hiddenByCollapsedGroup, collapsedMembers };
}

/**
 * グループ内メンバーをコンパクトなローカルグリッドに配置し、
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
  let gapX = 28;
  let gapY = 28;
  for (const e of edges) {
    if (memberIds.has(e.source) && memberIds.has(e.target)) {
      const lbl = estimateEdgeLabelBox(e);
      if (lbl.w > 0) {
        gapX = Math.max(gapX, Math.min(130, Math.round(lbl.w * 0.65 + 18)));
      }
      if (lbl.h > 0) {
        gapY = Math.max(gapY, Math.min(72, Math.round(lbl.h + 22)));
      }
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
 * 既存の枠リンク関係からクラスタ一覧（枠付きグループ＋枠外単体ノード＋空/折りたたみ枠）を構築する
 */
function buildGroupClusters(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  maxColsPerGroup = 2,
  excludeNodeIds?: Set<string>,
  excludeGroupIds?: Set<string>
): LayoutCluster[] {
  const { collapsedGroupIds, hiddenByCollapsedGroup } =
    getCollapsedGroupInfo(nodes);
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter(
    (n) =>
      n.data.kind !== 'group' &&
      !excludeNodeIds?.has(n.id) &&
      !hiddenByCollapsedGroup.has(n.id)
  );

  const membersByGroup = new Map<string, AppEcoNode[]>();
  const ungrouped: AppEcoNode[] = [];

  for (const n of cardNodes) {
    const gid = getPrimaryValidGroupId(n, groupNodeMap);
    if (gid && !collapsedGroupIds.has(gid)) {
      if (!membersByGroup.has(gid)) membersByGroup.set(gid, []);
      membersByGroup.get(gid)!.push(n);
    } else if (!gid) {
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

  // 空のグループ枠・折りたたみグループ枠も独立クラスタとして配置対象に含める
  for (const [gid, gNode] of groupNodeMap) {
    if (excludeGroupIds?.has(gid)) continue;
    if (membersByGroup.has(gid)) continue;
    const dim = getEcoNodeDimensions(gNode, entityMap);
    clusters.push({
      id: `grp_${gid}`,
      groupId: gid,
      groupNode: gNode,
      isStandaloneGroup: true,
      members: [],
      localOffsets: new Map(),
      width: dim.width,
      height: dim.height,
    });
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

interface UnitRect {
  id: string;
  groupId: string | null;
  isStandaloneGroup?: boolean;
  memberIds: string[];
  pinned: boolean;
  origX: number;
  origY: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function makePairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * 2つのユニット（またはノード）間の接続軸に応じた必要余白を算出する。
 * 横並び接続なら横方向のみ、縦並び接続なら縦方向のみラベル用の余白を確保することで、
 * 過剰な余白が発生するのを防ぐ。
 */
function getRequiredPairPadding(
  a: { x: number; y: number; w: number; h: number; groupId?: string | null },
  b: { x: number; y: number; w: number; h: number; groupId?: string | null },
  basePadding: number,
  edgeLabel?: { w: number; h: number }
): { padX: number; padY: number } {
  if (!edgeLabel || (edgeLabel.w === 0 && edgeLabel.h === 0)) {
    return { padX: basePadding, padY: basePadding };
  }

  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const dy = b.y + b.h / 2 - (a.y + a.h / 2);

  // 枠付きユニットはすでに枠パディングを持つため、枠間スペースからその分を控除して過剰余白を防ぐ
  const groupCount = (a.groupId ? 1 : 0) + (b.groupId ? 1 : 0);
  const groupDiscountX = groupCount * (GROUP_PAD_X * 0.7);
  const groupDiscountY = groupCount * (GROUP_PAD_BOTTOM * 0.6);

  if (Math.abs(dx) >= Math.abs(dy)) {
    const labelPadX = Math.round(edgeLabel.w * 0.85 + 22 - groupDiscountX);
    return {
      padX: Math.max(basePadding, Math.min(180, labelPadX)),
      padY: basePadding,
    };
  }

  const labelPadY = Math.round(edgeLabel.h + 20 - groupDiscountY);
  return {
    padX: basePadding,
    padY: Math.max(basePadding, Math.min(90, labelPadY)),
  };
}

/**
 * グループ枠内部で実際に重なっているメンバー同士だけを最小限の移動で分離する。
 * 重なりが無ければ一切動かさない（べき等性を保証）。
 */
function resolveInnerGroupOverlaps(
  members: AppEcoNode[],
  posMap: Map<string, { x: number; y: number }>,
  dimMap: Map<string, { width: number; height: number }>,
  pairEdgeLabel: Map<string, { w: number; h: number }>,
  pinnedNodeIds: Set<string>,
  innerPad = 20,
  verticalOnly = false
): boolean {
  if (members.length <= 1) return false;

  const rects = members.map((m) => {
    const p = posMap.get(m.id)!;
    const d = dimMap.get(m.id)!;
    return {
      id: m.id,
      pinned: pinnedNodeIds.has(m.id),
      origX: p.x,
      origY: p.y,
      x: p.x,
      y: p.y,
      w: d.width,
      h: d.height,
    };
  });

  // まず重なりがあるか確認（無ければ一切触らない）
  let hasInitialOverlap = false;
  for (let i = 0; i < rects.length && !hasInitialOverlap; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      const lbl = pairEdgeLabel.get(makePairKey(a.id, b.id));
      const { padX, padY } = getRequiredPairPadding(a, b, innerPad, lbl);
      const ovX = (a.w + b.w) / 2 + padX - Math.abs(b.x + b.w / 2 - (a.x + a.w / 2));
      const ovY = (a.h + b.h) / 2 + padY - Math.abs(b.y + b.h / 2 - (a.y + a.h / 2));
      if (ovX > 0 && ovY > 0) {
        hasInitialOverlap = true;
        break;
      }
    }
  }
  if (!hasInitialOverlap) return false;

  const origCenterX =
    rects.reduce((s, r) => s + r.origX + r.w / 2, 0) / rects.length;
  const origCenterY =
    rects.reduce((s, r) => s + r.origY + r.h / 2, 0) / rects.length;
  const hasPinned = rects.some((r) => r.pinned);

  for (let iter = 0; iter < 50; iter++) {
    let moved = false;
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        let dx = b.x + b.w / 2 - (a.x + a.w / 2);
        let dy = b.y + b.h / 2 - (a.y + a.h / 2);
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
          dx = verticalOnly ? 0 : (j - i) * 6;
          dy = (j - i) * 6;
        }
        const lbl = pairEdgeLabel.get(makePairKey(a.id, b.id));
        const { padX, padY } = getRequiredPairPadding(a, b, innerPad, lbl);
        const ovX = (a.w + b.w) / 2 + padX - Math.abs(dx);
        const ovY = (a.h + b.h) / 2 + padY - Math.abs(dy);
        if (ovX > 0 && ovY > 0) {
          moved = true;
          const wA = a.pinned && !b.pinned ? 0 : !a.pinned && b.pinned ? 1 : 0.5;
          const wB = 1 - wA;
          if (!verticalOnly && ovX <= ovY) {
            const push = Math.ceil(ovX) + 2;
            const sign = dx >= 0 ? 1 : -1;
            a.x -= sign * push * wA;
            b.x += sign * push * wB;
          } else {
            const push = Math.ceil(ovY) + 2;
            const sign = dy >= 0 ? 1 : -1;
            a.y -= sign * push * wA;
            b.y += sign * push * wB;
          }
        }
      }
    }
    if (!moved) break;
  }

  // ピン留めが無ければグループ重心を元の位置に維持
  let recenterX = 0;
  let recenterY = 0;
  if (!hasPinned) {
    const newCenterX =
      rects.reduce((s, r) => s + r.x + r.w / 2, 0) / rects.length;
    const newCenterY =
      rects.reduce((s, r) => s + r.y + r.h / 2, 0) / rects.length;
    recenterX = verticalOnly ? 0 : origCenterX - newCenterX;
    recenterY = origCenterY - newCenterY;
  }

  for (const r of rects) {
    posMap.set(r.id, {
      x: Math.round(r.x + recenterX),
      y: Math.round(r.y + recenterY),
    });
  }
  return true;
}

/**
 * 中心人物ノードを決定する（指定ID -> isFocus -> 最多接続ノード）
 */
function findRadialFocusNode(
  cardNodes: AppEcoNode[],
  edges: AppEcoEdge[],
  preferredCenterId?: string | null
): AppEcoNode {
  const focusByFlag = cardNodes.find((n) => n.data.isFocus);
  if (focusByFlag) return focusByFlag;
  if (preferredCenterId) {
    const byId = cardNodes.find((n) => n.id === preferredCenterId);
    if (byId) return byId;
  }
  const degree = new Map<string, number>();
  for (const n of cardNodes) degree.set(n.id, 0);
  for (const e of edges) {
    if (degree.has(e.source) && degree.has(e.target) && e.source !== e.target) {
      degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
      degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
    }
  }
  return [...cardNodes].sort(
    (a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0)
  )[0];
}

/**
 * エッジラベル情報をノードペア・ユニットペア双方に集計する
 */
function buildEdgeLabelMaps(
  edges: AppEcoEdge[],
  nodeToUnit: Map<string, string>
): {
  edgeLabelMap: Map<string, { w: number; h: number }>;
  pairEdgeLabel: Map<string, { w: number; h: number }>;
} {
  const edgeLabelMap = new Map<string, { w: number; h: number }>();
  const pairEdgeLabel = new Map<string, { w: number; h: number }>();

  const register = (a: string, b: string, w: number, h: number) => {
    if (w === 0 && h === 0) return;
    const k = makePairKey(a, b);
    const prev = pairEdgeLabel.get(k);
    if (!prev) {
      pairEdgeLabel.set(k, { w, h });
    } else {
      pairEdgeLabel.set(k, {
        w: Math.max(prev.w, w),
        h: Math.max(prev.h, h),
      });
    }
  };

  for (const e of edges) {
    const lbl = estimateEdgeLabelBox(e);
    edgeLabelMap.set(e.id, lbl);
    register(e.source, e.target, lbl.w, lbl.h);
    const ua = nodeToUnit.get(e.source);
    const ub = nodeToUnit.get(e.target);
    if (ua && ub && ua !== ub) {
      register(ua, ub, lbl.w, lbl.h);
    }
  }

  return { edgeLabelMap, pairEdgeLabel };
}

/**
 * ユニット一覧を構築するヘルパー（空のグループ枠・折りたたみグループ枠も含める）
 */
function buildUnitRects(
  membersByGroup: Map<string, AppEcoNode[]>,
  ungrouped: AppEcoNode[],
  groupNodeMap: Map<string, AppEcoNode>,
  posMap: Map<string, { x: number; y: number }>,
  dimMap: Map<string, { width: number; height: number }>,
  pinnedNodeIds: Set<string>,
  entityMap?: Map<string, EntityProfile>,
  collapsedMembers?: Map<string, AppEcoNode[]>
): UnitRect[] {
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
      isStandaloneGroup: false,
      memberIds: members.map((m) => m.id),
      pinned: members.some((m) => pinnedNodeIds.has(m.id)),
      origX: ux,
      origY: uy,
      x: ux,
      y: uy,
      w: Math.max(280, maxX - minX + GROUP_PAD_X * 2),
      h: Math.max(180, maxY - minY + padTop + GROUP_PAD_BOTTOM),
    });
  }

  // 空のグループ枠・折りたたみグループ枠も衝突・配置ユニットに含める
  for (const [gid, gNode] of groupNodeMap) {
    if (membersByGroup.has(gid)) continue;
    const p = posMap.get(gid) ?? gNode.position;
    const gDim = entityMap
      ? getEcoNodeDimensions(gNode, entityMap)
      : {
          width: gNode.data.groupCollapsed
            ? 250
            : gNode.data.groupWidth ?? (Number(gNode.style?.width) || 640),
          height: gNode.data.groupCollapsed
            ? 86
            : gNode.data.groupHeight ?? (Number(gNode.style?.height) || 320),
        };
    const hiddenIds = (collapsedMembers?.get(gid) ?? []).map((m) => m.id);
    units.push({
      id: gid,
      groupId: gid,
      isStandaloneGroup: true,
      memberIds: hiddenIds,
      pinned: hiddenIds.some((id) => pinnedNodeIds.has(id)),
      origX: p.x,
      origY: p.y,
      x: p.x,
      y: p.y,
      w: gDim.width,
      h: gDim.height,
    });
  }

  for (const n of ungrouped) {
    const p = posMap.get(n.id)!;
    const dim = dimMap.get(n.id)!;
    units.push({
      id: n.id,
      groupId: null,
      isStandaloneGroup: false,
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

  return units;
}

/**
 * ユニットの移動差分を posMap（カードノード＋空/折りたたみグループ枠）へ適用する
 */
function applyUnitDeltasToPosMap(
  units: UnitRect[],
  posMap: Map<string, { x: number; y: number }>,
  shiftX = 0,
  shiftY = 0
): void {
  for (const u of units) {
    const dx = Math.round(u.x - u.origX + shiftX);
    const dy = Math.round(u.y - u.origY + shiftY);
    if (dx === 0 && dy === 0) continue;
    if (u.isStandaloneGroup && u.groupId) {
      const gp = posMap.get(u.groupId);
      if (gp) {
        posMap.set(u.groupId, { x: gp.x + dx, y: gp.y + dy });
      }
    }
    for (const mid of u.memberIds) {
      const p = posMap.get(mid);
      if (p) {
        posMap.set(mid, { x: p.x + dx, y: p.y + dy });
      }
    }
  }
}

/**
 * posMap の座標をノード配列へ反映し、展開グループ枠を自動フィットする
 */
function applyPosMapAndFitGroups(
  nodes: AppEcoNode[],
  posMap: Map<string, { x: number; y: number }>,
  entityMap: Map<string, EntityProfile>,
  movedStandaloneGroupIds?: Set<string>
): AppEcoNode[] {
  const updated = nodes.map((n) => {
    if (n.data.kind === 'group') {
      if (movedStandaloneGroupIds?.has(n.id)) {
        const gp = posMap.get(n.id);
        return gp ? { ...n, position: gp } : n;
      }
      return n;
    }
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });
  return fitGroupsToLinkedNodes(updated, entityMap);
}

/**
 * ユニット同士に重なりが1つでもあるか判定する
 */
function hasAnyUnitOverlap(
  units: UnitRect[],
  padding: number,
  pairEdgeLabel: Map<string, { w: number; h: number }>
): boolean {
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const a = units[i];
      const b = units[j];
      const lbl = pairEdgeLabel.get(makePairKey(a.id, b.id));
      const { padX, padY } = getRequiredPairPadding(a, b, padding, lbl);
      const ovX = (a.w + b.w) / 2 + padX - Math.abs(b.x + b.w / 2 - (a.x + a.w / 2));
      const ovY = (a.h + b.h) / 2 + padY - Math.abs(b.y + b.h / 2 - (a.y + a.h / 2));
      if (ovX > 0 && ovY > 0) return true;
    }
  }
  return false;
}

/**
 * 小規模配列の全順列を生成する（並び順最適化用、n <= 7）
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
 * ユニットのサイズ（幅・高さ）に比例した円周上の配置角度配列を算出する。
 * 大きなグループ枠には広い角度幅、小さな単体ノードには狭い角度幅を配分し、
 * 円周上の余白の偏りを防ぐ。
 */
function computeProportionalCircleAngles(
  orderedUnits: { w: number; h: number }[],
  startAngle: number,
  padding: number
): number[] {
  const n = orderedUnits.length;
  if (n === 0) return [];
  if (n === 1) return [startAngle];

  const weights = orderedUnits.map((u) => Math.max(u.w, u.h) + padding * 1.5);
  const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;
  const spans = weights.map((w) => (2 * Math.PI * w) / totalWeight);

  // 最初のユニットの中心が startAngle になるようにオフセット
  const angles: number[] = [];
  let cursor = startAngle - spans[0] / 2;
  for (let i = 0; i < n; i++) {
    angles.push(cursor + spans[i] / 2);
    cursor += spans[i];
  }
  return angles;
}

/**
 * 指定された円周半径 R に全ユニットをサイズ比例角度で配置したときに重なりが無いか判定する
 */
function circleRadiusFits(
  orderedUnits: UnitRect[],
  radius: number,
  startAngle: number,
  padding: number,
  pairEdgeLabel: Map<string, { w: number; h: number }>
): boolean {
  const angles = computeProportionalCircleAngles(
    orderedUnits,
    startAngle,
    padding
  );
  const placed = orderedUnits.map((u, i) => {
    const angle = angles[i];
    return {
      id: u.id,
      groupId: u.groupId,
      x: Math.round(radius * Math.cos(angle) - u.w / 2),
      y: Math.round(radius * Math.sin(angle) - u.h / 2),
      w: u.w,
      h: u.h,
    };
  });

  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i];
      const b = placed[j];
      const lbl = pairEdgeLabel.get(makePairKey(a.id, b.id));
      const { padX, padY } = getRequiredPairPadding(a, b, padding, lbl);
      const ovX = (a.w + b.w) / 2 + padX - Math.abs(b.x + b.w / 2 - (a.x + a.w / 2));
      const ovY = (a.h + b.h) / 2 + padY - Math.abs(b.y + b.h / 2 - (a.y + a.h / 2));
      if (ovX > 0 && ovY > 0) return false;
    }
  }
  return true;
}

/**
 * 全ユニットが重ならずに収まる最小の円周半径を二分探索で求める
 */
function findMinCircleRadius(
  orderedUnits: UnitRect[],
  startAngle: number,
  padding: number,
  pairEdgeLabel: Map<string, { w: number; h: number }>
): number {
  if (orderedUnits.length <= 1) return 0;

  let low = 120;
  let high = Math.max(
    400,
    orderedUnits.reduce((s, u) => s + Math.max(u.w, u.h) + padding, 0)
  );

  // high が足りない場合は倍々で広げる
  while (!circleRadiusFits(orderedUnits, high, startAngle, padding, pairEdgeLabel) && high < 12000) {
    high *= 1.5;
  }

  for (let k = 0; k < 22; k++) {
    const mid = (low + high) / 2;
    if (circleRadiusFits(orderedUnits, mid, startAngle, padding, pairEdgeLabel)) {
      high = mid;
    } else {
      low = mid;
    }
  }

  // 丸め誤差で 1px 引っかからないよう +4px だけ余裕を取る
  return Math.ceil(high) + 4;
}

/**
 * 放射レイアウトのルール（中心固定・放射方向への押し出し）に則った被り解消。
 * 中心人物が属するグループ枠もヘッダー・パディング込みの1ユニットとして衝突判定し、
 * すでに重なりが無ければ一切動かさない（完全べき等）。
 */
function resolveRadialOverlaps(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  padding: number,
  focusNodeId?: string | null
): AppEcoNode[] {
  const { collapsedGroupIds, hiddenByCollapsedGroup, collapsedMembers } =
    getCollapsedGroupInfo(nodes);
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter(
    (n) => n.data.kind !== 'group' && !hiddenByCollapsedGroup.has(n.id)
  );
  if (cardNodes.length === 0) {
    return fitGroupsToLinkedNodes(nodes, entityMap);
  }

  const focusNode = findRadialFocusNode(cardNodes, edges, focusNodeId);
  const pinnedNodeIds = new Set<string>([focusNode.id]);

  const posMap = new Map<string, { x: number; y: number }>(
    nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }])
  );
  const dimMap = new Map<string, { width: number; height: number }>(
    cardNodes.map((n) => [n.id, getEcoNodeDimensions(n, entityMap)])
  );

  // 中心人物と同じ枠も含め、全展開グループ枠をヘッダー込みのユニットとして扱う
  const membersByGroup = new Map<string, AppEcoNode[]>();
  const ungrouped: AppEcoNode[] = [];
  for (const n of cardNodes) {
    const gid = getPrimaryValidGroupId(n, groupNodeMap);
    if (gid && !collapsedGroupIds.has(gid)) {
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
  for (const [cid, gid] of hiddenByCollapsedGroup) {
    nodeToUnit.set(cid, gid);
  }
  for (const n of ungrouped) nodeToUnit.set(n.id, n.id);

  const { pairEdgeLabel } = buildEdgeLabelMaps(edges, nodeToUnit);

  // 1. グループ内の重なりのみ最小限解消（中心人物はピン留め維持）
  for (const [, members] of membersByGroup) {
    resolveInnerGroupOverlaps(
      members,
      posMap,
      dimMap,
      pairEdgeLabel,
      pinnedNodeIds,
      Math.min(20, padding)
    );
  }

  const units = buildUnitRects(
    membersByGroup,
    ungrouped,
    groupNodeMap,
    posMap,
    dimMap,
    pinnedNodeIds,
    entityMap,
    collapsedMembers
  );

  const standaloneGroupIds = new Set(
    units.filter((u) => u.isStandaloneGroup && u.groupId).map((u) => u.groupId!)
  );

  if (!hasAnyUnitOverlap(units, padding, pairEdgeLabel)) {
    return applyPosMapAndFitGroups(nodes, posMap, entityMap, standaloneGroupIds);
  }

  const focusUnit =
    units.find((u) => u.pinned) ??
    units.find((u) => u.id === focusNode.id) ??
    units[0];
  const cx = focusUnit.x + focusUnit.w / 2;
  const cy = focusUnit.y + focusUnit.h / 2;

  // 2. 放射ルールに沿って最小限押し出す
  for (let iter = 0; iter < 200; iter++) {
    let moved = false;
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
          const fallbackAngle = ((i + j + 1) * Math.PI) / 4;
          dx = Math.cos(fallbackAngle) * 10;
          dy = Math.sin(fallbackAngle) * 10;
        }

        const lbl = pairEdgeLabel.get(makePairKey(a.id, b.id));
        const { padX, padY } = getRequiredPairPadding(a, b, padding, lbl);
        const ovX = (a.w + b.w) / 2 + padX - Math.abs(dx);
        const ovY = (a.h + b.h) / 2 + padY - Math.abs(dy);

        if (ovX <= 0 || ovY <= 0) continue;
        moved = true;

        // 片方が中心ユニットなら、他方を中心からの放射方向（外向き）へ確実に押し出す
        if (a.pinned !== b.pinned) {
          const mover = a.pinned ? b : a;
          const vx = mover.x + mover.w / 2 - cx;
          const vy = mover.y + mover.h / 2 - cy;
          const vlen = Math.hypot(vx, vy);
          const ux = vlen > 0.5 ? vx / vlen : Math.cos((i + j + 1) * 1.1);
          const uy = vlen > 0.5 ? vy / vlen : Math.sin((i + j + 1) * 1.1);
          const needX = Math.abs(ux) > 0.15 ? ovX / Math.abs(ux) : Number.POSITIVE_INFINITY;
          const needY = Math.abs(uy) > 0.15 ? ovY / Math.abs(uy) : Number.POSITIVE_INFINITY;
          const push = Math.min(Math.min(needX, needY), Math.max(ovX, ovY) * 1.5) + 2;
          mover.x += ux * push;
          mover.y += uy * push;
          continue;
        }

        // 非中心同士：中心からの距離を比較し、外側寄りのユニットを優先して放射＋最小軸で逃がす
        const distA = Math.hypot(acx - cx, acy - cy);
        const distB = Math.hypot(bcx - cx, bcy - cy);
        const angleA = Math.atan2(acy - cy, acx - cx);
        const angleB = Math.atan2(bcy - cy, bcx - cx);
        let angleDiff = Math.abs(angleA - angleB);
        if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;

        if (angleDiff < 0.38 && Math.abs(distA - distB) > 20) {
          // ほぼ同じ放射線上（内側リングと外側リングの干渉）：外側を放射方向へ押し出す
          const outer = distB >= distA ? b : a;
          const ovx = outer.x + outer.w / 2 - cx;
          const ovy = outer.y + outer.h / 2 - cy;
          const olen = Math.hypot(ovx, ovy) || 1;
          const ux = ovx / olen;
          const uy = ovy / olen;
          const needX = Math.abs(ux) > 0.15 ? ovX / Math.abs(ux) : Number.POSITIVE_INFINITY;
          const needY = Math.abs(uy) > 0.15 ? ovY / Math.abs(uy) : Number.POSITIVE_INFINITY;
          const push = Math.min(Math.min(needX, needY), Math.max(ovX, ovY) * 1.5) + 2;
          outer.x += ux * push;
          outer.y += uy * push;
        } else {
          // 同じリング内の隣接干渉：最小移動軸で均等に分離
          if (ovX <= ovY) {
            const push = Math.ceil(ovX) + 2;
            const sign = dx >= 0 ? 1 : -1;
            a.x -= sign * push * 0.5;
            b.x += sign * push * 0.5;
          } else {
            const push = Math.ceil(ovY) + 2;
            const sign = dy >= 0 ? 1 : -1;
            a.y -= sign * push * 0.5;
            b.y += sign * push * 0.5;
          }
        }
      }
    }
    if (!moved) break;
  }

  applyUnitDeltasToPosMap(units, posMap);
  return applyPosMapAndFitGroups(nodes, posMap, entityMap, standaloneGroupIds);
}

/**
 * 円形レイアウトのルール（円周上に均等配置・最小半径）に則った被り解消。
 * 空枠・折りたたみ枠も含め、すでに重なりが無ければ一切動かさない（完全べき等）。
 */
function resolveCircleOverlaps(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  padding: number
): AppEcoNode[] {
  const { collapsedGroupIds, hiddenByCollapsedGroup, collapsedMembers } =
    getCollapsedGroupInfo(nodes);
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter(
    (n) => n.data.kind !== 'group' && !hiddenByCollapsedGroup.has(n.id)
  );
  if (cardNodes.length === 0 && groupNodeMap.size <= 1) {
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
    const gid = getPrimaryValidGroupId(n, groupNodeMap);
    if (gid && !collapsedGroupIds.has(gid)) {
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
  for (const [cid, gid] of hiddenByCollapsedGroup) {
    nodeToUnit.set(cid, gid);
  }
  for (const n of ungrouped) nodeToUnit.set(n.id, n.id);

  const { pairEdgeLabel } = buildEdgeLabelMaps(edges, nodeToUnit);

  for (const [, members] of membersByGroup) {
    resolveInnerGroupOverlaps(
      members,
      posMap,
      dimMap,
      pairEdgeLabel,
      new Set(),
      Math.min(20, padding)
    );
  }

  const units = buildUnitRects(
    membersByGroup,
    ungrouped,
    groupNodeMap,
    posMap,
    dimMap,
    new Set(),
    entityMap,
    collapsedMembers
  );

  const standaloneGroupIds = new Set(
    units.filter((u) => u.isStandaloneGroup && u.groupId).map((u) => u.groupId!)
  );

  if (units.length <= 1 || !hasAnyUnitOverlap(units, padding, pairEdgeLabel)) {
    return applyPosMapAndFitGroups(nodes, posMap, entityMap, standaloneGroupIds);
  }

  // 現在の重心と角度順を維持したまま、重ならない最小半径の円周上に配置
  const cx = Math.round(
    units.reduce((s, u) => s + u.x + u.w / 2, 0) / units.length
  );
  const cy = Math.round(
    units.reduce((s, u) => s + u.y + u.h / 2, 0) / units.length
  );

  const sorted = [...units].sort((a, b) => {
    const angA = Math.atan2(a.y + a.h / 2 - cy, a.x + a.w / 2 - cx);
    const angB = Math.atan2(b.y + b.h / 2 - cy, b.x + b.w / 2 - cx);
    return angA - angB;
  });

  const startAngle = Math.atan2(
    sorted[0].y + sorted[0].h / 2 - cy,
    sorted[0].x + sorted[0].w / 2 - cx
  );
  const minRadius = findMinCircleRadius(
    sorted,
    startAngle,
    padding,
    pairEdgeLabel
  );
  const angles = computeProportionalCircleAngles(sorted, startAngle, padding);

  sorted.forEach((u, i) => {
    const angle = angles[i];
    u.x = Math.round(cx + minRadius * Math.cos(angle) - u.w / 2);
    u.y = Math.round(cy + minRadius * Math.sin(angle) - u.h / 2);
  });

  applyUnitDeltasToPosMap(units, posMap);
  return applyPosMapAndFitGroups(nodes, posMap, entityMap, standaloneGroupIds);
}

/**
 * 陣営別レイアウトのルール（陣営・所属ごとの横列構造を維持）に則った被り解消。
 * 各列内の重なりは縦方向優先で解消し、列同士の重なりは X 軸方向のみ最小限押し出す。
 * 空枠・折りたたみ枠も列として扱い、すでに重なりが無ければ一切動かさない（完全べき等）。
 */
function resolveAffiliationOverlaps(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  padding: number
): AppEcoNode[] {
  const { collapsedGroupIds, hiddenByCollapsedGroup, collapsedMembers } =
    getCollapsedGroupInfo(nodes);
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter(
    (n) => n.data.kind !== 'group' && !hiddenByCollapsedGroup.has(n.id)
  );
  if (cardNodes.length === 0 && groupNodeMap.size <= 1) {
    return fitGroupsToLinkedNodes(nodes, entityMap);
  }

  const posMap = new Map<string, { x: number; y: number }>(
    nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }])
  );
  const dimMap = new Map<string, { width: number; height: number }>(
    cardNodes.map((n) => [n.id, getEcoNodeDimensions(n, entityMap)])
  );

  // 陣営枠ごと、および未所属ノードは所属名ごとに列を構築
  const columnsMap = new Map<
    string,
    {
      id: string;
      groupId: string | null;
      isStandaloneGroup?: boolean;
      members: AppEcoNode[];
    }
  >();
  const nodeToCol = new Map<string, string>();

  for (const n of cardNodes) {
    const gid = getPrimaryValidGroupId(n, groupNodeMap);
    if (gid && !collapsedGroupIds.has(gid)) {
      const colId = `grp_${gid}`;
      if (!columnsMap.has(colId)) {
        columnsMap.set(colId, { id: colId, groupId: gid, members: [] });
      }
      columnsMap.get(colId)!.members.push(n);
      nodeToCol.set(n.id, colId);
    } else {
      const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
      const aff = getPrimaryAffiliation(ent) || '未分類・個人';
      const colId = `aff_${aff}`;
      if (!columnsMap.has(colId)) {
        columnsMap.set(colId, { id: colId, groupId: null, members: [] });
      }
      columnsMap.get(colId)!.members.push(n);
      nodeToCol.set(n.id, colId);
    }
  }

  // 空グループ枠・折りたたみグループ枠も列として追加
  const standaloneGroupIds = new Set<string>();
  for (const [gid] of groupNodeMap) {
    const colId = `grp_${gid}`;
    if (!columnsMap.has(colId)) {
      columnsMap.set(colId, {
        id: colId,
        groupId: gid,
        isStandaloneGroup: true,
        members: [],
      });
      standaloneGroupIds.add(gid);
    }
  }
  for (const [cid, gid] of hiddenByCollapsedGroup) {
    nodeToCol.set(cid, `grp_${gid}`);
  }

  const { pairEdgeLabel } = buildEdgeLabelMaps(edges, nodeToCol);

  // 1. 各列内の重なりを最小限解消（列構造を崩さない）
  for (const col of columnsMap.values()) {
    if (col.isStandaloneGroup) continue;
    resolveInnerGroupOverlaps(
      col.members,
      posMap,
      dimMap,
      pairEdgeLabel,
      new Set(),
      Math.min(22, padding),
      col.groupId === null // 枠なしの所属列は縦1列を維持
    );
  }

  // 2. 各列の横幅・左端を算出し、現在の X 順に並べて列間の重なりだけを X 方向に解消
  interface ColBounds {
    id: string;
    groupId: string | null;
    isStandaloneGroup?: boolean;
    memberIds: string[];
    minX: number;
    maxX: number;
    shiftX: number;
  }

  const cols: ColBounds[] = [];
  for (const col of columnsMap.values()) {
    if (col.isStandaloneGroup && col.groupId) {
      const gNode = groupNodeMap.get(col.groupId)!;
      const gp = posMap.get(col.groupId) ?? gNode.position;
      const gDim = getEcoNodeDimensions(gNode, entityMap);
      cols.push({
        id: col.id,
        groupId: col.groupId,
        isStandaloneGroup: true,
        memberIds: (collapsedMembers.get(col.groupId) ?? []).map((m) => m.id),
        minX: gp.x,
        maxX: gp.x + gDim.width,
        shiftX: 0,
      });
      continue;
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    for (const m of col.members) {
      const p = posMap.get(m.id)!;
      const d = dimMap.get(m.id)!;
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x + d.width);
    }
    if (col.groupId) {
      minX -= GROUP_PAD_X;
      maxX += GROUP_PAD_X;
    }
    cols.push({
      id: col.id,
      groupId: col.groupId,
      memberIds: col.members.map((m) => m.id),
      minX,
      maxX,
      shiftX: 0,
    });
  }

  cols.sort((a, b) => a.minX - b.minX);

  // 隣接列間のエッジ本数を集計（2本以上集中する場合は少し余裕を持たせる）
  const pairEdgeCount = new Map<string, number>();
  for (const e of edges) {
    const ca = nodeToCol.get(e.source);
    const cb = nodeToCol.get(e.target);
    if (ca && cb && ca !== cb) {
      const k = makePairKey(ca, cb);
      pairEdgeCount.set(k, (pairEdgeCount.get(k) ?? 0) + 1);
    }
  }

  const baseColGap = Math.max(44, padding + 16);
  for (let i = 1; i < cols.length; i++) {
    const prev = cols[i - 1];
    const curr = cols[i];
    const reqGap = computeAffiliationColGap(
      prev.id,
      curr.id,
      prev.groupId !== null,
      curr.groupId !== null,
      baseColGap,
      pairEdgeLabel,
      pairEdgeCount
    );

    const prevRight = prev.maxX + prev.shiftX;
    const currLeft = curr.minX + curr.shiftX;
    if (currLeft < prevRight + reqGap) {
      curr.shiftX += Math.ceil(prevRight + reqGap - currLeft);
    }
  }

  for (const col of cols) {
    if (col.shiftX === 0) continue;
    if (col.isStandaloneGroup && col.groupId) {
      const gp = posMap.get(col.groupId);
      if (gp) {
        posMap.set(col.groupId, { x: Math.round(gp.x + col.shiftX), y: gp.y });
      }
    }
    for (const mid of col.memberIds) {
      const p = posMap.get(mid)!;
      posMap.set(mid, { x: Math.round(p.x + col.shiftX), y: p.y });
    }
  }

  return applyPosMapAndFitGroups(nodes, posMap, entityMap, standaloneGroupIds);
}

/**
 * 自由配置（配置ボタン未押下）時の被り解消：
 * - 現在の配置を極力尊重し、実際に重なっている箇所だけをコンパクトな余白で分離する。
 * - 空のグループ枠・折りたたみグループ枠も衝突対象に含める。
 * - 無条件の引き寄せやグループ内の強制並び替えを行わず、すでに重なりが無ければ一切動かさない（べき等）。
 */
function resolveFreeOverlaps(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  padding: number,
  pinnedNodeIds: Set<string>,
  skipEdgeAvoidance = false
): AppEcoNode[] {
  const { collapsedGroupIds, hiddenByCollapsedGroup, collapsedMembers } =
    getCollapsedGroupInfo(nodes);
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter(
    (n) => n.data.kind !== 'group' && !hiddenByCollapsedGroup.has(n.id)
  );
  if (cardNodes.length === 0 && groupNodeMap.size <= 1) {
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
    const gid = getPrimaryValidGroupId(n, groupNodeMap);
    if (gid && !collapsedGroupIds.has(gid)) {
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
  for (const [cid, gid] of hiddenByCollapsedGroup) {
    nodeToUnit.set(cid, gid);
  }
  for (const n of ungrouped) nodeToUnit.set(n.id, n.id);

  const { edgeLabelMap, pairEdgeLabel } = buildEdgeLabelMaps(edges, nodeToUnit);

  // 1. グループ内で重なっているメンバーだけを最小限分離
  let anyInnerMoved = false;
  for (const [, members] of membersByGroup) {
    const moved = resolveInnerGroupOverlaps(
      members,
      posMap,
      dimMap,
      pairEdgeLabel,
      pinnedNodeIds,
      Math.min(20, padding)
    );
    if (moved) anyInnerMoved = true;
  }

  // 2. ユニット（枠ブロック＋枠外単体ノード＋空/折りたたみ枠）を構築
  const units = buildUnitRects(
    membersByGroup,
    ungrouped,
    groupNodeMap,
    posMap,
    dimMap,
    pinnedNodeIds,
    entityMap,
    collapsedMembers
  );
  const standaloneGroupIds = new Set(
    units.filter((u) => u.isStandaloneGroup && u.groupId).map((u) => u.groupId!)
  );
  const unitMap = new Map(units.map((u) => [u.id, u]));

  const getLiveNodeRect = (nodeId: string): Rect | null => {
    const uId = nodeToUnit.get(nodeId);
    if (!uId) return null;
    const u = unitMap.get(uId);
    if (!u) return null;
    if (u.isStandaloneGroup) {
      return { x: u.x, y: u.y, w: u.w, h: u.h };
    }
    const p = posMap.get(nodeId);
    const dim = dimMap.get(nodeId);
    if (!p || !dim) return null;
    return {
      x: p.x + (u.x - u.origX),
      y: p.y + (u.y - u.origY),
      w: dim.width,
      h: dim.height,
    };
  };

  const resolveUnitPairPass = (): boolean => {
    let moved = false;
    for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        const a = units[i];
        const b = units[j];
        let dx = b.x + b.w / 2 - (a.x + a.w / 2);
        let dy = b.y + b.h / 2 - (a.y + a.h / 2);
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
          dx = (j - i) * 8;
          dy = 4;
        }

        const lbl = pairEdgeLabel.get(makePairKey(a.id, b.id));
        const { padX, padY } = getRequiredPairPadding(a, b, padding, lbl);
        const overlapX = (a.w + b.w) / 2 + padX - Math.abs(dx);
        const overlapY = (a.h + b.h) / 2 + padY - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          const weightA =
            a.pinned && !b.pinned ? 0 : !a.pinned && b.pinned ? 1 : 0.5;
          const weightB = 1 - weightA;

          if (overlapX <= overlapY) {
            const push = Math.ceil(overlapX) + 2;
            const sign = dx >= 0 ? 1 : -1;
            a.x -= sign * push * weightA;
            b.x += sign * push * weightB;
          } else {
            const push = Math.ceil(overlapY) + 2;
            const sign = dy >= 0 ? 1 : -1;
            a.y -= sign * push * weightA;
            b.y += sign * push * weightB;
          }
        }
      }
    }
    return moved;
  };

  // 3. ユニット間の重なり解消（収束まで最大200回反復）
  let anyUnitMoved = false;
  for (let iter = 0; iter < 200; iter++) {
    const moved = resolveUnitPairPass();
    if (moved) anyUnitMoved = true;
    else break;
  }

  // 4. 第3ノードへのエッジ線分・ラベル被り回避（実際に被っている場合のみ最小限で押し出し）
  if (!skipEdgeAvoidance) {
    const EDGE_SEG_MARGIN = 10;
    const EDGE_LBL_MARGIN = 6;
    for (let iter = 0; iter < 24; iter++) {
      let edgeMoved = false;

      for (const e of edges) {
        const srcRect = getLiveNodeRect(e.source);
        const tgtRect = getLiveNodeRect(e.target);
        if (!srcRect || !tgtRect) continue;

        const srcUnitId = nodeToUnit.get(e.source);
        const tgtUnitId = nodeToUnit.get(e.target);
        if (srcUnitId === tgtUnitId) continue;

        const geom = computeEdgeGeometry(srcRect, tgtRect);
        const lbl = edgeLabelMap.get(e.id) ?? { w: 0, h: 0 };
        const hasLabel = lbl.w > 0 && lbl.h > 0;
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
          if (
            !otherUnitId ||
            otherUnitId === srcUnitId ||
            otherUnitId === tgtUnitId
          ) {
            continue;
          }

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
            EDGE_SEG_MARGIN
          );

          const ovLabelX = hasLabel
            ? oRect.w / 2 + halfLW + EDGE_LBL_MARGIN - Math.abs(ocx - geom.mx)
            : -1;
          const ovLabelY = hasLabel
            ? oRect.h / 2 + halfLH + EDGE_LBL_MARGIN - Math.abs(ocy - geom.my)
            : -1;
          const hitsLabel = ovLabelX > 0 && ovLabelY > 0;

          if (!hitsSegment && !hitsLabel) continue;

          const otherUnit = unitMap.get(otherUnitId)!;
          const signedDist = (ocx - geom.sx) * nx + (ocy - geom.sy) * ny;
          const side = signedDist >= 0 ? 1 : -1;

          const segPush = hitsSegment
            ? Math.max(
                14,
                (Math.abs(nx) * oRect.w + Math.abs(ny) * oRect.h) * 0.25 + 10
              )
            : 0;
          const lblPush = hitsLabel ? Math.min(ovLabelX, ovLabelY) * 0.65 + 6 : 0;
          const push = Math.min(56, Math.max(segPush, lblPush));

          if (!otherUnit.pinned) {
            otherUnit.x += nx * side * push;
            otherUnit.y += ny * side * push;
            edgeMoved = true;
            anyUnitMoved = true;
          }
        }
      }

      if (!edgeMoved) break;

      // 押し出し直後にユニット間重なりを即座に解消して整合させる
      for (let k = 0; k < 60; k++) {
        if (!resolveUnitPairPass()) break;
      }
    }

    // 最後にユニット間の重なりが確実にゼロになるまで仕上げる
    for (let k = 0; k < 120; k++) {
      if (!resolveUnitPairPass()) break;
    }
  }

  if (!anyInnerMoved && !anyUnitMoved) {
    return fitGroupsToLinkedNodes(nodes, entityMap);
  }

  // 実際に動いた結果、画面左上の負領域にはみ出した場合のみ最小限オフセット補正
  let shiftX = 0;
  let shiftY = 0;
  if (pinnedNodeIds.size === 0) {
    const minUnitX = Math.min(...units.map((u) => u.x));
    const minUnitY = Math.min(...units.map((u) => u.y));
    shiftX = minUnitX < 24 ? Math.ceil(24 - minUnitX) : 0;
    shiftY = minUnitY < 24 ? Math.ceil(24 - minUnitY) : 0;
  }

  applyUnitDeltasToPosMap(units, posMap, shiftX, shiftY);
  return applyPosMapAndFitGroups(nodes, posMap, entityMap, standaloneGroupIds);
}

/**
 * 実際の可視要素（カード同士、グループ枠同士、グループ枠と非所属カード）に
 * 視覚的な重なりが残っているか検査する（兼任ノードを共有する2枠間の重なりは正当として除外）。
 */
function hasVisualOverlapRemaining(
  nodes: AppEcoNode[],
  entityMap: Map<string, EntityProfile>
): boolean {
  const { hiddenByCollapsedGroup } = getCollapsedGroupInfo(nodes);
  const cards = nodes.filter(
    (n) => n.data.kind !== 'group' && !hiddenByCollapsedGroup.has(n.id)
  );
  const groups = nodes.filter((n) => n.data.kind === 'group');

  const rectOf = (n: AppEcoNode): Rect => {
    const d = getEcoNodeDimensions(n, entityMap);
    return { x: n.position.x, y: n.position.y, w: d.width, h: d.height };
  };

  const intersects = (a: Rect, b: Rect) =>
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y;

  // 1. カード同士の重なり
  const cardRects = cards.map((c) => ({ node: c, rect: rectOf(c) }));
  for (let i = 0; i < cardRects.length; i++) {
    for (let j = i + 1; j < cardRects.length; j++) {
      if (intersects(cardRects[i].rect, cardRects[j].rect)) return true;
    }
  }

  // 兼任ノードを共有するグループ枠ペアを事前収集
  const sharedGroupPairs = new Set<string>();
  for (const c of cards) {
    const gids = getNodeLinkedGroupIds(c.data);
    for (let i = 0; i < gids.length; i++) {
      for (let j = i + 1; j < gids.length; j++) {
        sharedGroupPairs.add(makePairKey(gids[i], gids[j]));
      }
    }
  }

  // 2. グループ枠同士の重なり（兼任共有ペアは除く）
  const groupRects = groups.map((g) => ({ node: g, rect: rectOf(g) }));
  for (let i = 0; i < groupRects.length; i++) {
    for (let j = i + 1; j < groupRects.length; j++) {
      if (
        sharedGroupPairs.has(
          makePairKey(groupRects[i].node.id, groupRects[j].node.id)
        )
      ) {
        continue;
      }
      if (intersects(groupRects[i].rect, groupRects[j].rect)) return true;
    }
  }

  // 3. グループ枠と非所属カードの重なり
  for (const g of groupRects) {
    for (const c of cardRects) {
      if (getNodeLinkedGroupIds(c.node.data).includes(g.node.id)) continue;
      if (intersects(g.rect, c.rect)) return true;
    }
  }

  return false;
}

/**
 * 配置モード（radial / circle / affiliation / genogram / force / free）のルールに則って被りを解消する。
 * すでにルールに則って重なりが解消されている状態では一切動かさない（完全べき等）。
 * モード固有の解消後に視覚的な重なりが残っていた場合は安全ネットで確実に解消する。
 */
export function resolveEcoNodeOverlaps(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  padding = DEFAULT_OVERLAP_PADDING,
  options: ResolveOverlapOptions = {}
): AppEcoNode[] {
  const mode = options.layoutMode ?? 'free';
  let result: AppEcoNode[];

  if (mode === 'radial') {
    result = resolveRadialOverlaps(
      nodes,
      edges,
      entityMap,
      padding,
      options.focusNodeId
    );
  } else if (mode === 'circle') {
    result = resolveCircleOverlaps(nodes, edges, entityMap, padding);
  } else if (mode === 'affiliation') {
    result = resolveAffiliationOverlaps(nodes, edges, entityMap, padding);
  } else if (mode === 'genogram') {
    result = resolveGenogramOverlaps(nodes, edges, entityMap, padding);
  } else if (mode === 'force') {
    const focusPinned =
      options.pinnedNodeIds ??
      new Set(
        nodes
          .filter((n) => n.data.kind !== 'group' && n.data.isFocus)
          .map((n) => n.id)
      );
    result = resolveFreeOverlaps(
      nodes,
      edges,
      entityMap,
      padding,
      focusPinned
    );
  } else {
    result = resolveFreeOverlaps(
      nodes,
      edges,
      entityMap,
      padding,
      options.pinnedNodeIds ?? new Set<string>()
    );
  }

  // 全モード共通の安全ネット：視覚的な重なりが1箇所でも残っていれば最小限の分離で確実に解消する
  if (hasVisualOverlapRemaining(result, entityMap)) {
    result = resolveFreeOverlaps(
      result,
      edges,
      entityMap,
      Math.max(18, padding),
      options.pinnedNodeIds ?? new Set<string>(),
      true
    );
  }

  return result;
}

/**
 * 陣営別レイアウトで隣り合う2列間の必要横余白を算出する。
 * ラベル幅と、2列間に複数エッジが集中している場合の余裕を考慮する。
 */
function computeAffiliationColGap(
  colAId: string,
  colBId: string,
  aIsGroup: boolean,
  bIsGroup: boolean,
  baseColGap: number,
  pairEdgeLabel: Map<string, { w: number; h: number }>,
  pairEdgeCount: Map<string, number>
): number {
  const key = makePairKey(colAId, colBId);
  const lbl = pairEdgeLabel.get(key);
  const edgeCount = pairEdgeCount.get(key) ?? 0;
  const groupCount = (aIsGroup ? 1 : 0) + (bIsGroup ? 1 : 0);
  const multiEdgeBonus = edgeCount >= 2 ? 22 : 0;
  const labelGap =
    lbl && lbl.w > 0
      ? Math.min(
          155,
          Math.round(
            lbl.w * 0.8 + 26 + multiEdgeBonus - groupCount * GROUP_PAD_X * 0.55
          )
        )
      : multiEdgeBonus > 0
      ? baseColGap + multiEdgeBonus
      : 0;
  return Math.max(baseColGap, labelGap);
}

/**
 * 円形レイアウトのクラスタ並び順を最適化する（弦の交差数＋円周距離コスト最小化）。
 */
function optimizeCircleClusterOrder(
  clusters: LayoutCluster[],
  edges: AppEcoEdge[]
): LayoutCluster[] {
  const n = clusters.length;
  if (n <= 3) return clusters;

  const nodeToIdx = new Map<string, number>();
  clusters.forEach((c, idx) => {
    for (const m of c.members) nodeToIdx.set(m.id, idx);
  });

  const pairWeights = new Map<string, number>();
  const weightedEdges: [number, number, number][] = [];
  for (const e of edges) {
    const a = nodeToIdx.get(e.source);
    const b = nodeToIdx.get(e.target);
    if (a === undefined || b === undefined || a === b) continue;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    pairWeights.set(key, (pairWeights.get(key) ?? 0) + 1);
  }
  for (const [k, w] of pairWeights) {
    const [a, b] = k.split(':').map(Number);
    weightedEdges.push([a, b, w]);
  }
  if (weightedEdges.length <= 1) return clusters;

  if (n <= 7) {
    // 先頭クラスタを固定して回転対称を除いた全順列を評価
    const restIndices = Array.from({ length: n - 1 }, (_, i) => i + 1);
    let bestOrder: number[] = [0, ...restIndices];
    let bestCost = Number.POSITIVE_INFINITY;

    for (const perm of generatePermutations(restIndices)) {
      const order = [0, ...perm];
      const posOf = new Array<number>(n);
      order.forEach((origIdx, pos) => {
        posOf[origIdx] = pos;
      });

      let cost = 0;
      const chords: [number, number, number][] = [];
      for (const [u, v, w] of weightedEdges) {
        const pu = posOf[u];
        const pv = posOf[v];
        const p1 = Math.min(pu, pv);
        const p2 = Math.max(pu, pv);
        const stepDist = Math.min(p2 - p1, n - (p2 - p1));
        cost += stepDist * stepDist * w * 10;
        chords.push([p1, p2, w]);
      }

      // 円周上の弦交差判定：p1 < q1 < p2 < q2 なら交差
      for (let i = 0; i < chords.length; i++) {
        const [a1, a2, wa] = chords[i];
        for (let j = i + 1; j < chords.length; j++) {
          const [b1, b2, wb] = chords[j];
          if (a1 === b1 || a1 === b2 || a2 === b1 || a2 === b2) continue;
          const crosses =
            (a1 < b1 && b1 < a2 && a2 < b2) || (b1 < a1 && a1 < b2 && b2 < a2);
          if (crosses) {
            cost += 1000 * wa * wb;
          }
        }
      }

      if (cost < bestCost) {
        bestCost = cost;
        bestOrder = order;
      }
    }

    return bestOrder.map((idx) => clusters[idx]);
  }

  // n > 7 の場合は接続の強いクラスタを隣接させる貪欲法
  const adj = Array.from({ length: n }, () => new Map<number, number>());
  for (const [a, b, w] of weightedEdges) {
    adj[a].set(b, w);
    adj[b].set(a, w);
  }
  const visited = new Set<number>([0]);
  const order = [0];
  while (order.length < n) {
    const last = order[order.length - 1];
    let bestNext = -1;
    let bestW = -1;
    for (let i = 0; i < n; i++) {
      if (visited.has(i)) continue;
      const w = adj[last].get(i) ?? 0;
      if (w > bestW) {
        bestW = w;
        bestNext = i;
      }
    }
    if (bestNext === -1) {
      for (let i = 0; i < n; i++) {
        if (!visited.has(i)) {
          bestNext = i;
          break;
        }
      }
    }
    visited.add(bestNext);
    order.push(bestNext);
  }
  return order.map((idx) => clusters[idx]);
}

/**
 * 陣営別レイアウトの列並び順を最適化する（他列を飛び越える貫通エッジを最小化）。
 */
function optimizeAffiliationColumnOrder(
  clusters: LayoutCluster[],
  edges: AppEcoEdge[]
): LayoutCluster[] {
  const m = clusters.length;
  if (m <= 2) return clusters;

  const nodeToIdx = new Map<string, number>();
  clusters.forEach((c, idx) => {
    for (const mem of c.members) nodeToIdx.set(mem.id, idx);
  });

  const pairWeights = new Map<string, number>();
  const weightedEdges: [number, number, number][] = [];
  for (const e of edges) {
    const a = nodeToIdx.get(e.source);
    const b = nodeToIdx.get(e.target);
    if (a === undefined || b === undefined || a === b) continue;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    pairWeights.set(key, (pairWeights.get(key) ?? 0) + 1);
  }
  if (weightedEdges.length === 0 && pairWeights.size === 0) return clusters;
  for (const [k, w] of pairWeights) {
    const [a, b] = k.split(':').map(Number);
    weightedEdges.push([a, b, w]);
  }

  if (m <= 7) {
    const indices = Array.from({ length: m }, (_, i) => i);
    let bestOrder = indices;
    let bestCost = Number.POSITIVE_INFINITY;

    for (const order of generatePermutations(indices)) {
      const posOf = new Array<number>(m);
      order.forEach((origIdx, pos) => {
        posOf[origIdx] = pos;
      });

      let cost = 0;
      for (const [u, v, w] of weightedEdges) {
        const dist = Math.abs(posOf[u] - posOf[v]);
        // 列を飛び越すエッジ（dist > 1）に重いペナルティを与えて他枠貫通を防ぐ
        if (dist > 1) {
          cost += (dist - 1) * 1000 * w;
        }
        cost += dist * w * 10;
      }
      // 同コストならグループ枠を左寄りにまとめるタイブレーク
      for (let pos = 0; pos < m; pos++) {
        if (clusters[order[pos]].groupId) {
          cost += pos * 0.1;
        }
      }

      if (cost < bestCost) {
        bestCost = cost;
        bestOrder = order;
      }
    }

    return bestOrder.map((idx) => clusters[idx]);
  }

  // m > 7 の場合は次数最小のノードを端にして貪欲に隣接接続を繋ぐ
  const degree = new Array<number>(m).fill(0);
  const adj = Array.from({ length: m }, () => new Map<number, number>());
  for (const [a, b, w] of weightedEdges) {
    degree[a] += w;
    degree[b] += w;
    adj[a].set(b, w);
    adj[b].set(a, w);
  }
  let start = 0;
  for (let i = 1; i < m; i++) {
    if (degree[i] > 0 && (degree[start] === 0 || degree[i] < degree[start])) {
      start = i;
    }
  }
  const visited = new Set<number>([start]);
  const order = [start];
  while (order.length < m) {
    const last = order[order.length - 1];
    let bestNext = -1;
    let bestW = -1;
    for (let i = 0; i < m; i++) {
      if (visited.has(i)) continue;
      const w = adj[last].get(i) ?? 0;
      if (w > bestW) {
        bestW = w;
        bestNext = i;
      }
    }
    if (bestNext === -1) {
      for (let i = 0; i < m; i++) {
        if (!visited.has(i)) {
          bestNext = i;
          break;
        }
      }
    }
    visited.add(bestNext);
    order.push(bestNext);
  }
  return order.map((idx) => clusters[idx]);
}

/**
 * 配置ボタン押下時に、各グループ枠内（メンバー4人以下）の並び順を
 * 外部エッジの距離・他メンバー貫通が最小になるように最適化する。
 * （配置計算時に1回だけ呼び、被り解消ボタン押下時は呼ばないためべき等性を保つ）
 */
function optimizeClusterInnerOrders(
  clusters: LayoutCluster[],
  clusterOrigins: Map<string, { x: number; y: number }>,
  posMap: Map<string, { x: number; y: number }>,
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  maxColsPerGroup = 2
): void {
  const dimMap = new Map<string, { width: number; height: number }>();
  for (const c of clusters) {
    for (const m of c.members) {
      dimMap.set(m.id, getEcoNodeDimensions(m, entityMap));
    }
  }

  for (const c of clusters) {
    if (!c.groupId || c.members.length <= 1 || c.members.length > 4) continue;
    const origin = clusterOrigins.get(c.id);
    if (!origin) continue;

    const memberIds = new Set(c.members.map((m) => m.id));
    const relevantEdges = edges.filter(
      (e) => memberIds.has(e.source) || memberIds.has(e.target)
    );
    if (relevantEdges.length === 0) continue;

    let bestCluster = c;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const perm of generatePermutations(c.members)) {
      const candidate = buildClusterLocalLayout(
        c.id,
        c.groupId,
        perm,
        entityMap,
        edges,
        c.groupNode,
        maxColsPerGroup
      );
      // 枠の現在中心を保ったまま評価
      const ox = origin.x + (c.width - candidate.width) / 2;
      const oy = origin.y + (c.height - candidate.height) / 2;

      const testRects = new Map<string, Rect>();
      for (const m of perm) {
        const off = candidate.localOffsets.get(m.id)!;
        const dim = dimMap.get(m.id)!;
        testRects.set(m.id, {
          x: ox + off.dx,
          y: oy + off.dy,
          w: dim.width,
          h: dim.height,
        });
      }

      let score = 0;
      for (const e of relevantEdges) {
        const sRect =
          testRects.get(e.source) ??
          (posMap.has(e.source) && dimMap.has(e.source)
            ? {
                x: posMap.get(e.source)!.x,
                y: posMap.get(e.source)!.y,
                w: dimMap.get(e.source)!.width,
                h: dimMap.get(e.source)!.height,
              }
            : null);
        const tRect =
          testRects.get(e.target) ??
          (posMap.has(e.target) && dimMap.has(e.target)
            ? {
                x: posMap.get(e.target)!.x,
                y: posMap.get(e.target)!.y,
                w: dimMap.get(e.target)!.width,
                h: dimMap.get(e.target)!.height,
              }
            : null);
        if (!sRect || !tRect) continue;

        const geom = computeEdgeGeometry(sRect, tRect);
        score += Math.hypot(geom.tx - geom.sx, geom.ty - geom.sy);

        // 同枠内の他メンバーにエッジが貫通する場合は重いペナルティ
        for (const other of perm) {
          if (other.id === e.source || other.id === e.target) continue;
          const oRect = testRects.get(other.id)!;
          if (
            segmentIntersectsRect(geom.sx, geom.sy, geom.tx, geom.ty, oRect, 14)
          ) {
            score += 4000;
          }
        }
      }

      if (score < bestScore) {
        bestScore = score;
        bestCluster = candidate;
      }
    }

    const ox = origin.x + (c.width - bestCluster.width) / 2;
    const oy = origin.y + (c.height - bestCluster.height) / 2;
    for (const m of bestCluster.members) {
      const off = bestCluster.localOffsets.get(m.id)!;
      posMap.set(m.id, {
        x: Math.round(ox + off.dx),
        y: Math.round(oy + off.dy),
      });
    }
  }
}

/**
 * エコマップ標準「中心人物・放射レイアウト」：
 * - 中心人物（isFocus、なければ指定ID・最多接続ノード）をキャンバス中央に固定配置する。
 * - 中心人物と同じ陣営枠に属するメンバーは中心の上側にコンパクトな矩形でまとめ、
 *   枠内のデッドスペースを防ぐ。
 * - 外部の第1リング要素は左右・下側へバランスよく放射展開し、
 *   第2リング以降は親クラスタの実際の外縁からコンパクトな距離に配置する。
 */
export function computeRadialEcoLayout(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  preferredCenterId?: string | null
): AppEcoNode[] {
  const cardNodes = nodes.filter((n) => n.data.kind !== 'group');
  if (cardNodes.length === 0) return nodes;

  const focusNode = findRadialFocusNode(cardNodes, edges, preferredCenterId);
  const focusDim = getEcoNodeDimensions(focusNode, entityMap);
  const centerX = 820;
  const centerY = 520;
  const posMap = new Map<string, { x: number; y: number }>();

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

  // 中心人物と同じグループ枠のメンバーを分離して中心の上側にコンパクトに配置
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const focusGroupId = getPrimaryValidGroupId(focusNode, groupNodeMap);
  const sameGroupMembers = focusGroupId
    ? cardNodes.filter(
        (n) =>
          n.id !== focusNode.id &&
          getPrimaryValidGroupId(n, groupNodeMap) === focusGroupId
      )
    : [];
  const sameGroupMemberIds = new Set(sameGroupMembers.map((m) => m.id));

  let focusBlockHalfW = focusDim.width / 2;
  let focusBlockHalfH = focusDim.height / 2;

  if (sameGroupMembers.length > 0) {
    const gapX = 36;
    const gapY = 38;
    const dims = sameGroupMembers.map((m) => ({
      node: m,
      dim: getEcoNodeDimensions(m, entityMap),
    }));
    const rowWidth =
      dims.reduce((s, item) => s + item.dim.width, 0) +
      Math.max(0, dims.length - 1) * gapX;
    const maxRowH = Math.max(...dims.map((item) => item.dim.height));
    const rowY = Math.round(centerY - focusDim.height / 2 - gapY - maxRowH);
    let curX = Math.round(centerX - rowWidth / 2);

    for (const item of dims) {
      posMap.set(item.node.id, {
        x: curX,
        y: rowY + Math.round((maxRowH - item.dim.height) / 2),
      });
      curX += item.dim.width + gapX;
    }

    focusBlockHalfW = Math.max(focusDim.width, rowWidth) / 2 + GROUP_PAD_X;
    focusBlockHalfH =
      focusDim.height / 2 + gapY + maxRowH + GROUP_PAD_BOTTOM;
  }

  // 外部クラスタを構築（中心人物と同枠メンバーおよび中心枠自体は除外）
  const excludeIds = new Set<string>([focusNode.id, ...sameGroupMemberIds]);
  const excludeGroupIds = focusGroupId ? new Set<string>([focusGroupId]) : undefined;
  const clusters = buildGroupClusters(
    nodes,
    edges,
    entityMap,
    2,
    excludeIds,
    excludeGroupIds
  );
  const { collapsedMembers } = getCollapsedGroupInfo(nodes);
  const standaloneGroupIds = new Set(
    clusters
      .filter((c) => c.isStandaloneGroup && c.groupId)
      .map((c) => c.groupId!)
  );

  if (clusters.length === 0) {
    const placed = nodes.map((n) => {
      const p = posMap.get(n.id);
      return p ? { ...n, position: p } : n;
    });
    return resolveEcoNodeOverlaps(placed, edges, entityMap, DEFAULT_OVERLAP_PADDING, {
      layoutMode: 'radial',
      focusNodeId: focusNode.id,
      pinnedNodeIds: new Set([focusNode.id]),
    });
  }

  const nodeToCluster = new Map<string, string>();
  for (const c of clusters) {
    for (const m of c.members) {
      nodeToCluster.set(m.id, c.id);
    }
  }

  const CENTER_KEY = '__CENTER__';
  const clusterNeighbors = new Map<string, Set<string>>();
  clusterNeighbors.set(CENTER_KEY, new Set());
  for (const c of clusters) {
    clusterNeighbors.set(c.id, new Set());
  }

  let maxLabelWidth = 0;
  for (const e of edges) {
    const lbl = estimateEdgeLabelBox(e);
    maxLabelWidth = Math.max(maxLabelWidth, lbl.w);
    const cs = excludeIds.has(e.source) ? CENTER_KEY : nodeToCluster.get(e.source);
    const ct = excludeIds.has(e.target) ? CENTER_KEY : nodeToCluster.get(e.target);
    if (cs && ct && cs !== ct) {
      clusterNeighbors.get(cs)!.add(ct);
      clusterNeighbors.get(ct)!.add(cs);
    }
  }

  // BFS で各外部クラスタのリング距離を算出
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

  const clusterCenterMap = new Map<string, { x: number; y: number }>();
  const clusterOrigins = new Map<string, { x: number; y: number }>();
  const clusterAngle = new Map<string, number>();

  const placeClusterAt = (c: LayoutCluster, cx: number, cy: number) => {
    const originX = Math.round(cx - c.width / 2);
    const originY = Math.round(cy - c.height / 2);
    clusterCenterMap.set(c.id, { x: cx, y: cy });
    clusterOrigins.set(c.id, { x: originX, y: originY });
    if (c.isStandaloneGroup && c.groupId && c.groupNode) {
      const dx = originX - c.groupNode.position.x;
      const dy = originY - c.groupNode.position.y;
      posMap.set(c.groupId, { x: originX, y: originY });
      for (const m of collapsedMembers.get(c.groupId) ?? []) {
        posMap.set(m.id, { x: Math.round(m.position.x + dx), y: Math.round(m.position.y + dy) });
      }
      return;
    }
    for (const m of c.members) {
      const off = c.localOffsets.get(m.id)!;
      posMap.set(m.id, {
        x: Math.round(originX + off.dx),
        y: Math.round(originY + off.dy),
      });
    }
  };

  const labelGap =
    maxLabelWidth > 0 ? Math.min(110, Math.round(maxLabelWidth * 0.55 + 32)) : 48;

  const sortedRingKeys = Array.from(rings.keys()).sort((a, b) => a - b);
  for (const rKey of sortedRingKeys) {
    const ringClusters = rings.get(rKey)!;

    if (rKey === 1) {
      // 大きいクラスタを左右対称に配置しやすいようソート
      ringClusters.sort((a, b) => b.members.length - a.members.length);

      const n1 = ringClusters.length;
      const hasTopSameGroup = sameGroupMembers.length > 0;

      // 角度決定：上側に同枠メンバーがいる場合は左右〜下側へ左右対称に展開する
      const angles: number[] = [];
      if (hasTopSameGroup) {
        if (n1 === 1) {
          angles.push(0); // 右側
        } else if (n1 === 2) {
          // 左右対称（右やや下・左やや下）で横長画面にバランスよく収める
          angles.push(0.18, Math.PI - 0.18);
        } else {
          // 右(0rad) から下(π/2) を経て左(π) まで均等展開
          const startA = -0.15;
          const endA = Math.PI + 0.15;
          for (let i = 0; i < n1; i++) {
            angles.push(startA + ((endA - startA) * i) / (n1 - 1));
          }
        }
      } else {
        // 同枠メンバーがいなければ全周360°に均等配置（左右対称）
        for (let i = 0; i < n1; i++) {
          angles.push((2 * Math.PI * i) / n1 - Math.PI / 2);
        }
      }

      const maxClusterHalfW = Math.max(...ringClusters.map((c) => c.width / 2));
      const maxClusterHalfH = Math.max(...ringClusters.map((c) => c.height / 2));
      const totalArc = ringClusters.reduce(
        (sum, c) => sum + Math.max(c.width, c.height) + 48,
        0
      );
      const baseRx = Math.max(
        focusBlockHalfW + maxClusterHalfW + labelGap,
        (totalArc / (2 * Math.PI)) * 1.12
      );
      const baseRy = Math.max(
        focusBlockHalfH + maxClusterHalfH + Math.min(80, labelGap),
        (totalArc / (2 * Math.PI)) * 0.88
      );

      ringClusters.forEach((c, i) => {
        const angle = angles[i];
        clusterAngle.set(c.id, angle);
        const cx = centerX + baseRx * Math.cos(angle);
        const cy = centerY + baseRy * Math.sin(angle);
        placeClusterAt(c, cx, cy);
      });
    } else {
      // 第2リング以降：接続先の親クラスタの実際の外縁から放射方向へコンパクトに配置
      const clusterById = new Map(clusters.map((c) => [c.id, c]));

      for (let i = 0; i < ringClusters.length; i++) {
        const c = ringClusters[i];
        const parents = Array.from(clusterNeighbors.get(c.id) ?? []).filter(
          (nb) => (ringMap.get(nb) ?? 99) < rKey && clusterCenterMap.has(nb)
        );

        let anchorX = centerX;
        let anchorY = centerY;
        let dirAngle = (2 * Math.PI * i) / ringClusters.length;
        let parentSpanX = focusBlockHalfW;
        let parentSpanY = focusBlockHalfH;

        if (parents.length > 0) {
          anchorX =
            parents.reduce((s, p) => s + clusterCenterMap.get(p)!.x, 0) /
            parents.length;
          anchorY =
            parents.reduce((s, p) => s + clusterCenterMap.get(p)!.y, 0) /
            parents.length;
          dirAngle = Math.atan2(anchorY - centerY, anchorX - centerX);
          const p0 = clusterById.get(parents[0]);
          if (p0) {
            parentSpanX = p0.width / 2;
            parentSpanY = p0.height / 2;
          }
        }

        const cosA = Math.cos(dirAngle);
        const sinA = Math.sin(dirAngle);
        const stepX = parentSpanX + c.width / 2 + Math.min(96, labelGap);
        const stepY = parentSpanY + c.height / 2 + Math.min(72, labelGap);

        clusterAngle.set(c.id, dirAngle);
        placeClusterAt(c, anchorX + stepX * cosA, anchorY + stepY * sinA);
      }
    }
  }

  // 外部グループ枠内のメンバー順も外部接続に合わせて最適化
  optimizeClusterInnerOrders(clusters, clusterOrigins, posMap, edges, entityMap, 2);

  const placed = nodes.map((n) => {
    if (n.data.kind === 'group' && !standaloneGroupIds.has(n.id)) return n;
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  return resolveEcoNodeOverlaps(placed, edges, entityMap, DEFAULT_OVERLAP_PADDING, {
    layoutMode: 'radial',
    focusNodeId: focusNode.id,
    pinnedNodeIds: new Set([focusNode.id]),
  });
}

/**
 * 円形レイアウト：
 * - 接続の強いクラスタ同士が隣り合うよう円周上の並び順を最適化（交差・長距離エッジ最小化）。
 * - ユニットサイズに比例した角度配分＋最小半径の二分探索で余白の偏りを解消。
 * - グループ枠内メンバーの並び順も外部接続に合わせて最適化する。
 */
export function computeCircleEcoLayout(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>
): AppEcoNode[] {
  const { collapsedMembers } = getCollapsedGroupInfo(nodes);
  const rawClusters = buildGroupClusters(nodes, edges, entityMap, 2);
  if (rawClusters.length === 0) return nodes;

  const clusters = optimizeCircleClusterOrder(rawClusters, edges);
  const standaloneGroupIds = new Set(
    clusters
      .filter((c) => c.isStandaloneGroup && c.groupId)
      .map((c) => c.groupId!)
  );

  const nodeToUnit = new Map<string, string>();
  const unitStubs: UnitRect[] = clusters.map((c) => {
    const uid = c.groupId ?? c.members[0].id;
    for (const m of c.members) nodeToUnit.set(m.id, uid);
    if (c.isStandaloneGroup && c.groupId) {
      for (const m of collapsedMembers.get(c.groupId) ?? []) {
        nodeToUnit.set(m.id, uid);
      }
    }
    return {
      id: uid,
      groupId: c.groupId,
      isStandaloneGroup: c.isStandaloneGroup,
      memberIds: c.members.map((m) => m.id),
      pinned: false,
      origX: 0,
      origY: 0,
      x: 0,
      y: 0,
      w: c.width,
      h: c.height,
    };
  });

  const { pairEdgeLabel } = buildEdgeLabelMaps(edges, nodeToUnit);
  const startAngle = -Math.PI * 0.75; // 左上スタートで左右バランス良く配置
  const radius = Math.max(
    200,
    findMinCircleRadius(
      unitStubs,
      startAngle,
      DEFAULT_OVERLAP_PADDING,
      pairEdgeLabel
    )
  );
  const angles = computeProportionalCircleAngles(
    unitStubs,
    startAngle,
    DEFAULT_OVERLAP_PADDING
  );
  const cx = Math.round(radius + 240);
  const cy = Math.round(radius + 200);

  const posMap = new Map<string, { x: number; y: number }>();
  const clusterOrigins = new Map<string, { x: number; y: number }>();
  clusters.forEach((c, i) => {
    const angle = angles[i];
    const ox = Math.round(cx + radius * Math.cos(angle) - c.width / 2);
    const oy = Math.round(cy + radius * Math.sin(angle) - c.height / 2);
    clusterOrigins.set(c.id, { x: ox, y: oy });
    if (c.isStandaloneGroup && c.groupId && c.groupNode) {
      const dx = ox - c.groupNode.position.x;
      const dy = oy - c.groupNode.position.y;
      posMap.set(c.groupId, { x: ox, y: oy });
      for (const m of collapsedMembers.get(c.groupId) ?? []) {
        posMap.set(m.id, { x: Math.round(m.position.x + dx), y: Math.round(m.position.y + dy) });
      }
      return;
    }
    for (const m of c.members) {
      const off = c.localOffsets.get(m.id)!;
      posMap.set(m.id, {
        x: Math.round(ox + off.dx),
        y: Math.round(oy + off.dy),
      });
    }
  });

  // グループ枠内のメンバー並び順も外部エッジの貫通・交差が最小になるよう最適化
  optimizeClusterInnerOrders(clusters, clusterOrigins, posMap, edges, entityMap, 2);

  const placed = nodes.map((n) => {
    if (n.data.kind === 'group' && !standaloneGroupIds.has(n.id)) return n;
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  return resolveEcoNodeOverlaps(placed, edges, entityMap, DEFAULT_OVERLAP_PADDING, {
    layoutMode: 'circle',
  });
}

/**
 * 陣営・枠別クラスタ整列：
 * - 他陣営の枠を飛び越える関係線が発生しないよう列の並び順を最適化。
 * - 全列を縦方向（Y軸）中央揃えにしてバランスを改善。
 * - 複数エッジが集中する列間には適切なラベル余白を確保し、枠内メンバー順も最適化する。
 */
export function computeAffiliationGridLayout(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>
): AppEcoNode[] {
  const { collapsedGroupIds, hiddenByCollapsedGroup, collapsedMembers } =
    getCollapsedGroupInfo(nodes);
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter(
    (n) => n.data.kind !== 'group' && !hiddenByCollapsedGroup.has(n.id)
  );
  if (cardNodes.length === 0 && groupNodeMap.size === 0) return nodes;

  const membersByGroup = new Map<string, AppEcoNode[]>();
  const ungroupedByAff = new Map<string, AppEcoNode[]>();

  for (const n of cardNodes) {
    const gid = getPrimaryValidGroupId(n, groupNodeMap);
    if (gid && !collapsedGroupIds.has(gid)) {
      if (!membersByGroup.has(gid)) membersByGroup.set(gid, []);
      membersByGroup.get(gid)!.push(n);
    } else {
      const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
      const key = getPrimaryAffiliation(ent) || '未分類・個人';
      if (!ungroupedByAff.has(key)) ungroupedByAff.set(key, []);
      ungroupedByAff.get(key)!.push(n);
    }
  }

  const rawClusters: LayoutCluster[] = [];
  const standaloneGroupIds = new Set<string>();
  for (const [gid, members] of membersByGroup) {
    rawClusters.push(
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
  for (const [gid, gNode] of groupNodeMap) {
    if (membersByGroup.has(gid)) continue;
    const dim = getEcoNodeDimensions(gNode, entityMap);
    rawClusters.push({
      id: `grp_${gid}`,
      groupId: gid,
      groupNode: gNode,
      isStandaloneGroup: true,
      members: [],
      localOffsets: new Map(),
      width: dim.width,
      height: dim.height,
    });
    standaloneGroupIds.add(gid);
  }
  for (const [aff, members] of ungroupedByAff) {
    rawClusters.push(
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

  // 列の並び順を最適化して他陣営枠への貫通エッジを最小化
  const clusters = optimizeAffiliationColumnOrder(rawClusters, edges);

  const nodeToCol = new Map<string, string>();
  for (const c of clusters) {
    for (const m of c.members) nodeToCol.set(m.id, c.id);
    if (c.isStandaloneGroup && c.groupId) {
      for (const m of collapsedMembers.get(c.groupId) ?? []) {
        nodeToCol.set(m.id, c.id);
      }
    }
  }
  const { pairEdgeLabel } = buildEdgeLabelMaps(edges, nodeToCol);
  const pairEdgeCount = new Map<string, number>();
  for (const e of edges) {
    const ca = nodeToCol.get(e.source);
    const cb = nodeToCol.get(e.target);
    if (ca && cb && ca !== cb) {
      const k = makePairKey(ca, cb);
      pairEdgeCount.set(k, (pairEdgeCount.get(k) ?? 0) + 1);
    }
  }

  const maxColHeight = Math.max(...clusters.map((c) => c.height));
  const posMap = new Map<string, { x: number; y: number }>();
  const clusterOrigins = new Map<string, { x: number; y: number }>();
  let curX = 48;
  const startY = 48;
  const baseColGap = Math.max(44, DEFAULT_OVERLAP_PADDING + 16);

  clusters.forEach((c, idx) => {
    if (idx > 0) {
      const prev = clusters[idx - 1];
      curX += computeAffiliationColGap(
        prev.id,
        c.id,
        prev.groupId !== null,
        c.groupId !== null,
        baseColGap,
        pairEdgeLabel,
        pairEdgeCount
      );
    }

    // 縦中央揃え
    const colY = startY + Math.round((maxColHeight - c.height) / 2);
    clusterOrigins.set(c.id, { x: curX, y: colY });
    if (c.isStandaloneGroup && c.groupId && c.groupNode) {
      const dx = curX - c.groupNode.position.x;
      const dy = colY - c.groupNode.position.y;
      posMap.set(c.groupId, { x: Math.round(curX), y: Math.round(colY) });
      for (const m of collapsedMembers.get(c.groupId) ?? []) {
        posMap.set(m.id, {
          x: Math.round(m.position.x + dx),
          y: Math.round(m.position.y + dy),
        });
      }
    } else {
      for (const m of c.members) {
        const off = c.localOffsets.get(m.id)!;
        posMap.set(m.id, {
          x: Math.round(curX + off.dx),
          y: Math.round(colY + off.dy),
        });
      }
    }
    curX += c.width;
  });

  // グループ枠内のメンバー並び順も左右の接続列に合わせて最適化
  optimizeClusterInnerOrders(clusters, clusterOrigins, posMap, edges, entityMap, 2);

  const placed = nodes.map((n) => {
    if (n.data.kind === 'group' && !standaloneGroupIds.has(n.id)) return n;
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  return resolveEcoNodeOverlaps(placed, edges, entityMap, DEFAULT_OVERLAP_PADDING, {
    layoutMode: 'affiliation',
  });
}

const PARTNER_GENOGRAM_STYLES = new Set([
  'marriage',
  'cohabitation',
  'separation',
  'divorce',
]);
const PARENT_CHILD_GENOGRAM_STYLES = new Set(['parent_child', 'adoptive']);

/**
 * 各ノードの世代（-2:祖父母, -1:親, 0:本人, +1:子...）を
 * エンティティ設定と親子・婚姻エッジから決定する。
 */
function inferNodeGenerations(
  cardNodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>
): Map<string, number> {
  const genMap = new Map<string, number>();

  for (const n of cardNodes) {
    const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
    if (typeof ent?.generation === 'number' && Number.isFinite(ent.generation)) {
      genMap.set(n.id, ent.generation);
    }
  }

  // 明示設定が無い場合は中心人物（または最初のノード）を 0 世代の基準にする
  if (genMap.size === 0 && cardNodes.length > 0) {
    const anchor = cardNodes.find((n) => n.data.isFocus) ?? cardNodes[0];
    genMap.set(anchor.id, 0);
  }

  // 親子・婚姻エッジから未設定ノードの世代を反復伝播
  for (let pass = 0; pass < cardNodes.length; pass++) {
    let changed = false;
    for (const e of edges) {
      const gs = e.data?.genogramStyle ?? 'none';
      const sg = genMap.get(e.source);
      const tg = genMap.get(e.target);

      if (PARENT_CHILD_GENOGRAM_STYLES.has(gs)) {
        if (sg !== undefined && tg === undefined) {
          genMap.set(e.target, sg + 1);
          changed = true;
        } else if (tg !== undefined && sg === undefined) {
          genMap.set(e.source, tg - 1);
          changed = true;
        }
      } else if (PARTNER_GENOGRAM_STYLES.has(gs)) {
        if (sg !== undefined && tg === undefined) {
          genMap.set(e.target, sg);
          changed = true;
        } else if (tg !== undefined && sg === undefined) {
          genMap.set(e.source, tg);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  for (const n of cardNodes) {
    if (!genMap.has(n.id)) genMap.set(n.id, 0);
  }

  return genMap;
}

/**
 * ジェノグラム（世代別・家系図）ルールに則った被り解消：
 * - 世代ごとの段（行）を維持し、同じ段内で重なるカード同士だけを X 軸方向に分離する。
 * - 異なるグループ枠に属する隣接ノード間にはグループ枠の左右パディング分も考慮して余白を確保する。
 * - 上下の段同士が重なる場合のみ、下の段全体を Y 軸方向へ押し下げる（グループ枠ヘッダーも考慮）。
 * - すでに重なりが無ければ一切動かさない（完全べき等）。
 */
function resolveGenogramOverlaps(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>,
  padding: number
): AppEcoNode[] {
  const { collapsedGroupIds, hiddenByCollapsedGroup } =
    getCollapsedGroupInfo(nodes);
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter(
    (n) => n.data.kind !== 'group' && !hiddenByCollapsedGroup.has(n.id)
  );
  if (cardNodes.length <= 1) {
    return fitGroupsToLinkedNodes(nodes, entityMap);
  }

  const posMap = new Map<string, { x: number; y: number }>(
    nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }])
  );
  const dimMap = new Map<string, { width: number; height: number }>(
    cardNodes.map((n) => [n.id, getEcoNodeDimensions(n, entityMap)])
  );
  const nodeToSelf = new Map<string, string>(cardNodes.map((n) => [n.id, n.id]));
  const { pairEdgeLabel } = buildEdgeLabelMaps(edges, nodeToSelf);
  const genMap = inferNodeGenerations(cardNodes, edges, entityMap);

  const getActiveGroupId = (n: AppEcoNode): string | undefined => {
    const gid = getPrimaryValidGroupId(n, groupNodeMap);
    return gid && !collapsedGroupIds.has(gid) ? gid : undefined;
  };

  const rowsMap = new Map<number, AppEcoNode[]>();
  for (const n of cardNodes) {
    const g = genMap.get(n.id) ?? 0;
    if (!rowsMap.has(g)) rowsMap.set(g, []);
    rowsMap.get(g)!.push(n);
  }

  const sortedGens = Array.from(rowsMap.keys()).sort((a, b) => a - b);

  // 1. 各世代段（行）内で X 方向に重なりを解消（異なるグループ枠の境界には枠パディングを加算）
  for (const g of sortedGens) {
    const row = [...rowsMap.get(g)!].sort(
      (a, b) => posMap.get(a.id)!.x - posMap.get(b.id)!.x
    );
    for (let i = 1; i < row.length; i++) {
      const prev = row[i - 1];
      const curr = row[i];
      const pp = posMap.get(prev.id)!;
      const pd = dimMap.get(prev.id)!;
      const cp = posMap.get(curr.id)!;
      const cd = dimMap.get(curr.id)!;

      const lbl = pairEdgeLabel.get(makePairKey(prev.id, curr.id));
      const { padX } = getRequiredPairPadding(
        { x: pp.x, y: pp.y, w: pd.width, h: pd.height },
        { x: cp.x, y: cp.y, w: cd.width, h: cd.height },
        padding,
        lbl
      );

      const prevGid = getActiveGroupId(prev);
      const currGid = getActiveGroupId(curr);
      const groupBoundaryPad =
        prevGid !== currGid
          ? (prevGid ? GROUP_PAD_X : 0) + (currGid ? GROUP_PAD_X : 0)
          : 0;

      const minCurrX = pp.x + pd.width + padX + groupBoundaryPad;
      if (cp.x < minCurrX) {
        posMap.set(curr.id, { x: Math.ceil(minCurrX), y: cp.y });
      }
    }
  }

  // 2. 上下の世代段同士が縦に重なっている場合のみ、下の段を Y 方向に押し下げ（枠ヘッダー込み）
  const minRowGap = Math.max(56, padding + 28);
  let prevRowMaxY = Number.NEGATIVE_INFINITY;
  for (const g of sortedGens) {
    const row = rowsMap.get(g)!;
    let rowMinY = Number.POSITIVE_INFINITY;
    let rowMaxY = Number.NEGATIVE_INFINITY;
    for (const n of row) {
      const p = posMap.get(n.id)!;
      const d = dimMap.get(n.id)!;
      const gid = getActiveGroupId(n);
      const topExt = gid ? getGroupPadTop(groupNodeMap.get(gid)) : 0;
      const botExt = gid ? GROUP_PAD_BOTTOM : 0;
      rowMinY = Math.min(rowMinY, p.y - topExt);
      rowMaxY = Math.max(rowMaxY, p.y + d.height + botExt);
    }

    if (
      prevRowMaxY > Number.NEGATIVE_INFINITY &&
      rowMinY < prevRowMaxY + minRowGap
    ) {
      const shiftY = Math.ceil(prevRowMaxY + minRowGap - rowMinY);
      for (const n of row) {
        const p = posMap.get(n.id)!;
        posMap.set(n.id, { x: p.x, y: p.y + shiftY });
      }
      rowMaxY += shiftY;
    }

    prevRowMaxY = rowMaxY;
  }

  const updated = nodes.map((n) => {
    if (n.data.kind === 'group') return n;
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  return fitGroupsToLinkedNodes(updated, entityMap);
}

/**
 * ジェノグラム（世代別・家系図）レイアウト：
 * - 祖父母(-2) → 親(-1) → 本人(0) → 子(+1) → 孫(+2) の世代ごとに横段で整列。
 * - 婚姻・事実婚・別居・離婚のパートナー同士は同じ段で隣り合わせに配置。
 * - 同じグループ枠のメンバーは同じ段内で隣接させ、グループ枠同士の交差・重なりを防ぐ。
 * - 子世代は親ノード（または両親の中点）の真下付近へ寄せて交差を最小化。
 */
export function computeGenogramLayout(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>
): AppEcoNode[] {
  const { collapsedGroupIds, hiddenByCollapsedGroup } =
    getCollapsedGroupInfo(nodes);
  const groupNodeMap = new Map(
    nodes.filter((n) => n.data.kind === 'group').map((n) => [n.id, n])
  );
  const cardNodes = nodes.filter(
    (n) => n.data.kind !== 'group' && !hiddenByCollapsedGroup.has(n.id)
  );
  if (cardNodes.length === 0) return nodes;

  const getActiveGroupId = (n: AppEcoNode): string | undefined => {
    const gid = getPrimaryValidGroupId(n, groupNodeMap);
    return gid && !collapsedGroupIds.has(gid) ? gid : undefined;
  };

  const dimMap = new Map<string, { width: number; height: number }>(
    cardNodes.map((n) => [n.id, getEcoNodeDimensions(n, entityMap)])
  );
  const nodeToSelf = new Map<string, string>(cardNodes.map((n) => [n.id, n.id]));
  const { pairEdgeLabel } = buildEdgeLabelMaps(edges, nodeToSelf);
  const genMap = inferNodeGenerations(cardNodes, edges, entityMap);

  // パートナー関係と親子関係を収集
  const partnerMap = new Map<string, Set<string>>();
  const parentsOf = new Map<string, string[]>();
  for (const e of edges) {
    const gs = e.data?.genogramStyle ?? 'none';
    if (PARTNER_GENOGRAM_STYLES.has(gs)) {
      if (!partnerMap.has(e.source)) partnerMap.set(e.source, new Set());
      if (!partnerMap.has(e.target)) partnerMap.set(e.target, new Set());
      partnerMap.get(e.source)!.add(e.target);
      partnerMap.get(e.target)!.add(e.source);
    } else if (PARENT_CHILD_GENOGRAM_STYLES.has(gs)) {
      if (!parentsOf.has(e.target)) parentsOf.set(e.target, []);
      parentsOf.get(e.target)!.push(e.source);
    }
  }

  const rowsMap = new Map<number, AppEcoNode[]>();
  for (const n of cardNodes) {
    const g = genMap.get(n.id) ?? 0;
    if (!rowsMap.has(g)) rowsMap.set(g, []);
    rowsMap.get(g)!.push(n);
  }

  const sortedGens = Array.from(rowsMap.keys()).sort((a, b) => a - b);
  const posMap = new Map<string, { x: number; y: number }>();
  const rowGap = 72;
  let curY = 80;

  // グループ枠の一貫した左右順を決める（中心人物を含む枠を左寄り）
  const groupOrder = new Map<string, number>();
  let nextGroupOrd = 0;
  for (const n of cardNodes) {
    if (n.data.isFocus) {
      const gid = getActiveGroupId(n);
      if (gid && !groupOrder.has(gid)) groupOrder.set(gid, nextGroupOrd++);
    }
  }
  for (const n of cardNodes) {
    const gid = getActiveGroupId(n);
    if (gid && !groupOrder.has(gid)) groupOrder.set(gid, nextGroupOrd++);
  }

  for (const g of sortedGens) {
    const rowNodes = rowsMap.get(g)!;
    const rowIdSet = new Set(rowNodes.map((n) => n.id));

    // パートナー同士を同じグループにまとめる
    const visited = new Set<string>();
    const units: AppEcoNode[][] = [];

    for (const n of rowNodes) {
      if (visited.has(n.id)) continue;
      const group: AppEcoNode[] = [n];
      visited.add(n.id);
      for (const pid of partnerMap.get(n.id) ?? []) {
        if (!visited.has(pid) && rowIdSet.has(pid)) {
          const pNode = rowNodes.find((x) => x.id === pid);
          if (pNode) {
            group.push(pNode);
            visited.add(pid);
          }
        }
      }
      // 男性(□)を左、女性(○)を右に寄せるジェノグラム慣例順
      group.sort((a, b) => {
        const ga = a.data.entityId ? entityMap.get(a.data.entityId)?.genogramGender : undefined;
        const gb = b.data.entityId ? entityMap.get(b.data.entityId)?.genogramGender : undefined;
        const score = (x?: string) => (x === 'male' ? 0 : x === 'female' ? 2 : 1);
        return score(ga) - score(gb);
      });
      units.push(group);
    }

    // 親の平均 X 座標（すでに配置済みの親がいれば）でソートし、無ければグループ枠ごとにまとめて枠の交差を防ぐ
    const desiredCenterX = (group: AppEcoNode[]): number => {
      const parentXs: number[] = [];
      for (const m of group) {
        for (const pid of parentsOf.get(m.id) ?? []) {
          const pp = posMap.get(pid);
          const pd = dimMap.get(pid);
          if (pp && pd) parentXs.push(pp.x + pd.width / 2);
        }
      }
      if (parentXs.length > 0) {
        return parentXs.reduce((s, x) => s + x, 0) / parentXs.length;
      }
      return Number.POSITIVE_INFINITY;
    };

    const unitGroupOrder = (group: AppEcoNode[]): number => {
      for (const m of group) {
        const gid = getActiveGroupId(m);
        if (gid !== undefined && groupOrder.has(gid)) {
          return groupOrder.get(gid)!;
        }
      }
      return 9999;
    };

    units.sort((a, b) => {
      const xa = desiredCenterX(a);
      const xb = desiredCenterX(b);
      if (xa !== xb) return xa - xb;
      const ga = unitGroupOrder(a);
      const gb = unitGroupOrder(b);
      if (ga !== gb) return ga - gb;
      const aFocus = a.some((n) => n.data.isFocus) ? 0 : 1;
      const bFocus = b.some((n) => n.data.isFocus) ? 0 : 1;
      return aFocus - bFocus;
    });

    const orderedRow = units.flat();
    const rowMaxH = Math.max(...orderedRow.map((n) => dimMap.get(n.id)!.height));
    const rowHasGroup = orderedRow.some((n) => getActiveGroupId(n) !== undefined);
    const maxTopPad = rowHasGroup
      ? Math.max(
          ...orderedRow.map((n) => {
            const gid = getActiveGroupId(n);
            return gid ? getGroupPadTop(groupNodeMap.get(gid)) : 0;
          })
        )
      : 0;

    // 行全体の横幅を計算して中央揃え（x=760 基準、異グループ境界には枠パディングを加算）
    const xs: number[] = [0];
    for (let i = 1; i < orderedRow.length; i++) {
      const prev = orderedRow[i - 1];
      const curr = orderedRow[i];
      const pd = dimMap.get(prev.id)!;
      const lbl = pairEdgeLabel.get(makePairKey(prev.id, curr.id));
      const { padX } = getRequiredPairPadding(
        { x: 0, y: 0, w: pd.width, h: pd.height },
        {
          x: pd.width + 60,
          y: 0,
          w: dimMap.get(curr.id)!.width,
          h: dimMap.get(curr.id)!.height,
        },
        DEFAULT_OVERLAP_PADDING,
        lbl
      );
      const prevGid = getActiveGroupId(prev);
      const currGid = getActiveGroupId(curr);
      const groupBoundaryPad =
        prevGid !== currGid
          ? (prevGid ? GROUP_PAD_X : 0) + (currGid ? GROUP_PAD_X : 0)
          : 0;
      xs.push(xs[i - 1] + pd.width + padX + groupBoundaryPad);
    }

    const lastNode = orderedRow[orderedRow.length - 1];
    const totalRowW =
      xs[xs.length - 1] + dimMap.get(lastNode.id)!.width;
    const startX = Math.round(760 - totalRowW / 2);

    const rowTopY = curY + maxTopPad;
    orderedRow.forEach((n, idx) => {
      const d = dimMap.get(n.id)!;
      posMap.set(n.id, {
        x: Math.round(startX + xs[idx]),
        y: Math.round(rowTopY + (rowMaxH - d.height) / 2),
      });
    });

    curY = rowTopY + rowMaxH + (rowHasGroup ? GROUP_PAD_BOTTOM : 0) + rowGap;
  }

  const placed = nodes.map((n) => {
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  return resolveEcoNodeOverlaps(placed, edges, entityMap, DEFAULT_OVERLAP_PADDING, {
    layoutMode: 'genogram',
  });
}

/**
 * 力学モデル（Force-directed）自動配置
 * - グループ枠（陣営・世帯）を1つのクラスタ剛体として保ったまま力学シミュレーションを行うため、
 *   同じ枠のメンバーが散り散りになって枠が巨大化・重なり崩壊するのを防ぐ。
 * - 強い絆・親密な関係ほど近くに集まり、対立や疎遠・無関係なクラスタは自然に離れる。
 * - 枠内メンバー順も外部接続に合わせて最適化し、最後に重なり解消と枠フィットで仕上げる。
 */
export function computeForceEcoLayout(
  nodes: AppEcoNode[],
  edges: AppEcoEdge[],
  entityMap: Map<string, EntityProfile>
): AppEcoNode[] {
  const { collapsedMembers } = getCollapsedGroupInfo(nodes);
  const clusters = buildGroupClusters(nodes, edges, entityMap, 2);
  if (clusters.length <= 1) {
    return fitGroupsToLinkedNodes(nodes, entityMap);
  }

  const standaloneGroupIds = new Set(
    clusters
      .filter((c) => c.isStandaloneGroup && c.groupId)
      .map((c) => c.groupId!)
  );

  // 初期位置を円上に決定的に配置（再現性確保）
  const centerX = 760;
  const centerY = 480;
  const avgSpan =
    clusters.reduce((s, c) => s + Math.max(c.width, c.height), 0) /
    clusters.length;
  const initRadius = Math.max(280, (clusters.length * avgSpan) / (2 * Math.PI) * 1.15);

  interface SimBody {
    cluster: LayoutCluster;
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    pinned: boolean;
  }

  const bodies: SimBody[] = clusters.map((c, i) => {
    const hasFocus = c.members.some((m) => Boolean(m.data.isFocus));
    const angle = (2 * Math.PI * i) / clusters.length - Math.PI / 2;
    return {
      cluster: c,
      id: c.id,
      x: hasFocus ? centerX : centerX + Math.cos(angle) * initRadius,
      y: hasFocus ? centerY : centerY + Math.sin(angle) * initRadius,
      vx: 0,
      vy: 0,
      w: c.width,
      h: c.height,
      pinned: hasFocus,
    };
  });

  const nodeToClusterId = new Map<string, string>();
  for (const c of clusters) {
    for (const m of c.members) nodeToClusterId.set(m.id, c.id);
    if (c.isStandaloneGroup && c.groupId) {
      for (const m of collapsedMembers.get(c.groupId) ?? []) {
        nodeToClusterId.set(m.id, c.id);
      }
    }
  }

  const bodyById = new Map(bodies.map((b) => [b.id, b]));

  // クラスタ間のエッジを集約（複数接続があるクラスタ同士はより強く引き合う）
  interface ClusterEdge {
    aId: string;
    bId: string;
    maxStrength: number;
    count: number;
    allTension: boolean;
  }
  const clusterEdgeMap = new Map<string, ClusterEdge>();
  for (const e of edges) {
    const ca = nodeToClusterId.get(e.source);
    const cb = nodeToClusterId.get(e.target);
    if (!ca || !cb || ca === cb) continue;
    const key = makePairKey(ca, cb);
    const strength = e.data?.strength ?? 3;
    const isTension = (e.data?.relationType ?? 'neutral') === 'tension';
    const prev = clusterEdgeMap.get(key);
    if (!prev) {
      clusterEdgeMap.set(key, {
        aId: ca,
        bId: cb,
        maxStrength: strength,
        count: 1,
        allTension: isTension,
      });
    } else {
      prev.maxStrength = Math.max(prev.maxStrength, strength);
      prev.count += 1;
      prev.allTension = prev.allTension && isTension;
    }
  }
  const validEdges = Array.from(clusterEdgeMap.values());

  const iterations = 180;
  const repulsionK = 280000;
  const gravityK = 0.015;

  for (let iter = 0; iter < iterations; iter++) {
    const cooling = 1 - iter / iterations;
    const stepScale = 0.35 + 0.65 * cooling;

    // 1. 全ペア間のクーロン斥力＋矩形サイズに応じた近接反発
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const distSq = dx * dx + dy * dy + 1;
        const dist = Math.sqrt(distSq);
        if (dist < 1) {
          dx = (j - i) * 2;
          dy = 2;
        }
        const minSep =
          Math.hypot((a.w + b.w) * 0.5, (a.h + b.h) * 0.5) * 0.72 + 70;
        const force =
          repulsionK / distSq +
          (dist < minSep ? (minSep - dist) * 0.45 : 0);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        if (!a.pinned) {
          a.vx -= fx * 0.02;
          a.vy -= fy * 0.02;
        }
        if (!b.pinned) {
          b.vx += fx * 0.02;
          b.vy += fy * 0.02;
        }
      }
    }

    // 2. クラスタ間エッジによるバネ引力
    for (const ce of validEdges) {
      const a = bodyById.get(ce.aId)!;
      const b = bodyById.get(ce.bId)!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;

      const baseLen = (a.w + b.w) * 0.5 + 120;
      const idealLen = ce.allTension
        ? baseLen + 140
        : Math.max(240, baseLen + (5 - ce.maxStrength) * 34);
      const springK = ce.allTension
        ? 0.015
        : Math.min(0.11, 0.025 + ce.maxStrength * 0.012 + (ce.count - 1) * 0.008);

      const delta = dist - idealLen;
      const fx = (dx / dist) * delta * springK;
      const fy = (dy / dist) * delta * springK;

      if (!a.pinned) {
        a.vx += fx;
        a.vy += fy;
      }
      if (!b.pinned) {
        b.vx -= fx;
        b.vy -= fy;
      }
    }

    // 3. 緩やかな中心引力 & 速度減衰
    for (const b of bodies) {
      if (b.pinned) continue;
      b.vx += (centerX - b.x) * gravityK;
      b.vy += (centerY - b.y) * gravityK;
      b.vx *= 0.82;
      b.vy *= 0.82;

      const maxMove = 48 * stepScale;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > maxMove) {
        b.vx = (b.vx / speed) * maxMove;
        b.vy = (b.vy / speed) * maxMove;
      }
      b.x += b.vx;
      b.y += b.vy;
    }
  }

  const posMap = new Map<string, { x: number; y: number }>();
  const clusterOrigins = new Map<string, { x: number; y: number }>();
  for (const b of bodies) {
    const c = b.cluster;
    const ox = Math.round(b.x - c.width / 2);
    const oy = Math.round(b.y - c.height / 2);
    clusterOrigins.set(c.id, { x: ox, y: oy });
    if (c.isStandaloneGroup && c.groupId && c.groupNode) {
      const dx = ox - c.groupNode.position.x;
      const dy = oy - c.groupNode.position.y;
      posMap.set(c.groupId, { x: ox, y: oy });
      for (const m of collapsedMembers.get(c.groupId) ?? []) {
        posMap.set(m.id, {
          x: Math.round(m.position.x + dx),
          y: Math.round(m.position.y + dy),
        });
      }
    } else {
      for (const m of c.members) {
        const off = c.localOffsets.get(m.id)!;
        posMap.set(m.id, {
          x: Math.round(ox + off.dx),
          y: Math.round(oy + off.dy),
        });
      }
    }
  }

  // グループ枠内のメンバー並び順も外部接続に合わせて最適化
  optimizeClusterInnerOrders(clusters, clusterOrigins, posMap, edges, entityMap, 2);

  const placed = nodes.map((n) => {
    if (n.data.kind === 'group' && !standaloneGroupIds.has(n.id)) return n;
    const p = posMap.get(n.id);
    return p ? { ...n, position: p } : n;
  });

  const pinnedIds = new Set(
    nodes
      .filter((n) => n.data.kind !== 'group' && n.data.isFocus)
      .map((n) => n.id)
  );

  return resolveEcoNodeOverlaps(placed, edges, entityMap, DEFAULT_OVERLAP_PADDING, {
    pinnedNodeIds: pinnedIds.size > 0 ? pinnedIds : undefined,
    layoutMode: 'force',
  });
}
