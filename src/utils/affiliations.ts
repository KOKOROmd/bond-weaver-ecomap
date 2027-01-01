import type { EcoNodeData, EntityProfile } from '../types/ecomap';

/**
 * 所属・陣営リストをトリム＆重複除去して正規化する
 */
export function normalizeAffiliations(list: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

/**
 * エンティティの所属・陣営一覧を取得する（単一 affiliation からの後方互換あり）
 */
export function getEntityAffiliations(
  entity?: Pick<EntityProfile, 'affiliation' | 'affiliations'> | null
): string[] {
  if (!entity) return [];
  if (Array.isArray(entity.affiliations)) {
    return normalizeAffiliations(entity.affiliations);
  }
  const single = (entity.affiliation ?? '').trim();
  return single ? [single] : [];
}

/**
 * エンティティの主所属（先頭の陣営）を取得する
 */
export function getPrimaryAffiliation(
  entity?: Pick<EntityProfile, 'affiliation' | 'affiliations'> | null
): string {
  return getEntityAffiliations(entity)[0] ?? '';
}

/**
 * エンティティの所属・陣営一覧を表示用文字列に整形する
 */
export function formatEntityAffiliations(
  entity?: Pick<EntityProfile, 'affiliation' | 'affiliations'> | null,
  separator = ' / '
): string {
  return getEntityAffiliations(entity).join(separator);
}

/**
 * 複数陣営を EntityProfile のパッチ形式に変換する（affiliation との後方互換を維持）
 */
export function buildAffiliationsPatch(
  list: string[]
): Pick<EntityProfile, 'affiliation' | 'affiliations'> {
  const clean = normalizeAffiliations(list);
  return {
    affiliations: clean,
    affiliation: clean.join(' / '),
  };
}

/**
 * ノードがリンクされている陣営・グループ枠ID一覧を取得する（単一 linkedGroupId からの後方互換あり）
 */
export function getNodeLinkedGroupIds(
  data?: Pick<EcoNodeData, 'linkedGroupId' | 'linkedGroupIds'> | null
): string[] {
  if (!data) return [];
  if (Array.isArray(data.linkedGroupIds)) {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const id of data.linkedGroupIds) {
      if (id && !seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
    return result;
  }
  return data.linkedGroupId ? [data.linkedGroupId] : [];
}

/**
 * 複数枠リンクを EcoNodeData のパッチ形式に変換する（linkedGroupId との後方互換を維持）
 */
export function buildLinkedGroupPatch(
  groupIds: string[]
): Pick<EcoNodeData, 'linkedGroupId' | 'linkedGroupIds'> {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const id of groupIds) {
    if (id && !seen.has(id)) {
      seen.add(id);
      clean.push(id);
    }
  }
  return {
    linkedGroupId: clean[0],
    linkedGroupIds: clean.length > 0 ? clean : undefined,
  };
}
