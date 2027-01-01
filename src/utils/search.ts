import type {
  AppEcoEdge,
  AppEcoNode,
  EcoMapBoard,
  EcoNodeKind,
  EntityProfile,
} from '../types/ecomap';
import { GENOGRAM_EDGE_STYLE_META, RELATION_TYPE_META } from './colors';
import { getEntityAffiliations } from './affiliations';

export interface SearchMatchItem {
  type: 'node' | 'edge';
  id: string;
  label: string;
}

export function matchesNodeSearch(
  node: AppEcoNode,
  entity: EntityProfile | undefined,
  searchQuery: string,
  filterAffiliation: string,
  filterKind: EcoNodeKind | ''
): boolean {
  if (node.data.kind === 'group') return false;
  const effectiveKind = entity?.kind ?? node.data.kind;
  const displayName = entity?.name ?? node.data.title ?? '（無題）';
  const entityAffiliations = getEntityAffiliations(entity);

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    const customText = Object.values(entity?.customValues ?? {})
      .map(String)
      .join(' ')
      .toLowerCase();
    const haystack = [
      displayName,
      entity?.ruby ?? '',
      entity?.role ?? '',
      entityAffiliations.join(' '),
      entity?.tagline ?? '',
      entity?.bio ?? '',
      (entity?.tags ?? []).join(' '),
      node.data.statusNote ?? '',
      customText,
    ]
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  if (filterAffiliation && !entityAffiliations.includes(filterAffiliation)) {
    return false;
  }

  if (filterKind && effectiveKind !== filterKind) {
    return false;
  }

  return true;
}

export function matchesEdgeSearch(
  edge: AppEcoEdge,
  searchQuery: string
): boolean {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return false;
  const d = edge.data;
  const relMeta =
    RELATION_TYPE_META[d?.relationType ?? 'neutral'] ??
    RELATION_TYPE_META.neutral;
  const genoMeta =
    d?.genogramStyle && d.genogramStyle !== 'none'
      ? GENOGRAM_EDGE_STYLE_META[d.genogramStyle]
      : undefined;

  const haystack = [
    d?.label ?? '',
    d?.reverseLabel ?? '',
    d?.description ?? '',
    relMeta.label,
    relMeta.shortLabel,
    genoMeta?.label ?? '',
    genoMeta?.shortLabel ?? '',
  ]
    .join(' ')
    .toLowerCase();

  return haystack.includes(q);
}

export function collectSearchMatches(
  board: EcoMapBoard,
  entityMap: Map<string, EntityProfile>,
  searchQuery: string,
  filterAffiliation: string,
  filterKind: EcoNodeKind | ''
): SearchMatchItem[] {
  const hasQuery = searchQuery.trim() !== '';
  const hasFilter =
    hasQuery || filterAffiliation.trim() !== '' || filterKind !== '';
  if (!hasFilter) return [];

  const results: SearchMatchItem[] = [];

  for (const node of board.nodes) {
    if (node.data.kind === 'group') continue;
    const entity = node.data.entityId
      ? entityMap.get(node.data.entityId)
      : undefined;
    if (
      matchesNodeSearch(node, entity, searchQuery, filterAffiliation, filterKind)
    ) {
      results.push({
        type: 'node',
        id: node.id,
        label: entity?.name ?? node.data.title ?? '（無題）',
      });
    }
  }

  // エッジ検索はテキスト検索クエリがあるときに対象に含める
  if (hasQuery && !filterAffiliation && !filterKind) {
    for (const edge of board.edges) {
      if (matchesEdgeSearch(edge, searchQuery)) {
        const relMeta =
          RELATION_TYPE_META[edge.data?.relationType ?? 'neutral'] ??
          RELATION_TYPE_META.neutral;
        results.push({
          type: 'edge',
          id: edge.id,
          label: edge.data?.label?.trim() || relMeta.shortLabel,
        });
      }
    }
  }

  return results;
}
