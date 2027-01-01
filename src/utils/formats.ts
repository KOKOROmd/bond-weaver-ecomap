import type {
  AccentColor,
  AppEcoEdge,
  AppEcoNode,
  EcoMapBoard,
  EcoMapProject,
  EcoNodeKind,
  EntityProfile,
  GenogramEdgeStyle,
  GenogramGender,
  RelationDirection,
  RelationType,
} from '../types/ecomap';
import { ACCENT_COLORS, RELATION_TYPE_META } from './colors';
import { formatEntityAffiliations, getNodeLinkedGroupIds } from './affiliations';
import { getEcoNodeDimensions } from './autoLayout';

function escapeDot(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

function escapeD2String(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

function escapeCsvCell(val: string | number | boolean | undefined | null): string {
  const s = val === undefined || val === null ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Graphviz (DOT言語) 書き出し
 * 陣営枠(subgraph cluster_*)・非対称ラベル(taillabel/headlabel)・強度(penwidth)・色・破線を忠実に出力
 */
export function generateBoardDot(
  project: EcoMapProject,
  board: EcoMapBoard
): string {
  const entityMap = new Map(project.entities.map((e) => [e.id, e]));
  const lines: string[] = [];
  lines.push(`// BondWeaver Graphviz DOT export: ${board.name}`);
  lines.push('digraph EcoMap {');
  lines.push('  rankdir=LR;');
  lines.push('  overlap=false;');
  lines.push('  splines=true;');
  lines.push('  node [fontname="Hiragino Sans, Yu Gothic UI, sans-serif", fontsize=11, style="rounded,filled"];');
  lines.push('  edge [fontname="Hiragino Sans, Yu Gothic UI, sans-serif", fontsize=10];');
  lines.push('');

  const groupNodes = board.nodes.filter((n) => n.data.kind === 'group');
  const cardNodes = board.nodes.filter((n) => n.data.kind !== 'group');
  const safeIdMap = new Map<string, string>();
  cardNodes.forEach((n, idx) => safeIdMap.set(n.id, `n${idx + 1}`));

  const formatNodeDecl = (n: AppEcoNode, indent: string): string => {
    const id = safeIdMap.get(n.id)!;
    const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
    const name = ent?.name || n.data.title || '無題';
    const role = ent?.role ? `\\n(${ent.role})` : '';
    const color = ACCENT_COLORS[ent?.color ?? n.data.color ?? 'indigo']?.hex ?? '#6366f1';
    const shape =
      n.data.kind === 'organization'
        ? 'box3d'
        : n.data.kind === 'place'
        ? 'folder'
        : n.data.kind === 'concept'
        ? 'diamond'
        : n.data.kind === 'note'
        ? 'note'
        : 'box';
    const peripheries = n.data.isKeyPerson || n.data.isFocus ? ', peripheries=2' : '';
    return `${indent}${id} [label="${escapeDot(name)}${escapeDot(role)}", shape=${shape}, color="${color}", fillcolor="${color}22"${peripheries}];`;
  };

  const assignedNodeIds = new Set<string>();
  groupNodes.forEach((g, gIdx) => {
    const members = cardNodes.filter((n) =>
      getNodeLinkedGroupIds(n.data).includes(g.id)
    );
    if (members.length === 0) return;
    const gColor = ACCENT_COLORS[g.data.color ?? 'sky']?.hex ?? '#0ea5e9';
    lines.push(`  subgraph cluster_${gIdx + 1} {`);
    lines.push(`    label="${escapeDot(g.data.title || `グループ${gIdx + 1}`)}";`);
    lines.push(`    style="rounded,dashed,filled";`);
    lines.push(`    color="${gColor}";`);
    lines.push(`    fillcolor="${gColor}14";`);
    for (const m of members) {
      if (!assignedNodeIds.has(m.id)) {
        assignedNodeIds.add(m.id);
        lines.push(formatNodeDecl(m, '    '));
      }
    }
    lines.push('  }');
    lines.push('');
  });

  const ungrouped = cardNodes.filter((n) => !assignedNodeIds.has(n.id));
  if (ungrouped.length > 0) {
    for (const n of ungrouped) {
      lines.push(formatNodeDecl(n, '  '));
    }
    lines.push('');
  }

  for (const edge of board.edges) {
    const src = safeIdMap.get(edge.source);
    const tgt = safeIdMap.get(edge.target);
    if (!src || !tgt) continue;
    const d = edge.data;
    const rt = d?.relationType ?? 'neutral';
    const rtMeta = RELATION_TYPE_META[rt];
    const color =
      ACCENT_COLORS[d?.color ?? rtMeta.defaultColor]?.hex ?? '#64748b';
    const penwidth = (1 + (d?.strength ?? 3) * 0.55).toFixed(2);
    const attrs: string[] = [`color="${color}"`, `penwidth=${penwidth}`];

    if (d?.dashed || rt === 'weak') {
      attrs.push('style="dashed"');
    } else if (d?.zigzag || rt === 'tension') {
      attrs.push('style="tapered"');
    }

    if (d?.direction === 'bidirectional' || d?.direction === 'asymmetric') {
      attrs.push('dir=both');
    } else if (d?.direction === 'undirected') {
      attrs.push('dir=none');
    } else {
      attrs.push('dir=forward');
    }

    if (d?.direction === 'asymmetric' && d?.reverseLabel) {
      if (d.label) attrs.push(`headlabel="${escapeDot(d.label)}"`);
      attrs.push(`taillabel="${escapeDot(d.reverseLabel)}"`);
    } else if (d?.label) {
      attrs.push(`label="${escapeDot(d.label)}"`);
    }

    lines.push(`  ${src} -> ${tgt} [${attrs.join(', ')}];`);
  }

  lines.push('}');
  return lines.join('\n');
}

/**
 * D2 (Terrastruct) 書き出し
 */
export function generateBoardD2(
  project: EcoMapProject,
  board: EcoMapBoard
): string {
  const entityMap = new Map(project.entities.map((e) => [e.id, e]));
  const lines: string[] = [];
  lines.push(`# BondWeaver D2 export: ${board.name}`);
  lines.push('direction: right');
  lines.push('');

  const groupNodes = board.nodes.filter((n) => n.data.kind === 'group');
  const cardNodes = board.nodes.filter((n) => n.data.kind !== 'group');

  const nodePathMap = new Map<string, string>();
  const assigned = new Set<string>();

  const makeKey = (prefix: string, idx: number) => `${prefix}${idx + 1}`;

  groupNodes.forEach((g, gIdx) => {
    const members = cardNodes.filter((n) =>
      getNodeLinkedGroupIds(n.data).includes(g.id)
    );
    if (members.length === 0) return;
    const gKey = makeKey('group_', gIdx);
    const gTitle = escapeD2String(g.data.title || `グループ${gIdx + 1}`);
    const gColor = ACCENT_COLORS[g.data.color ?? 'sky']?.hex ?? '#0ea5e9';
    lines.push(`${gKey}: "${gTitle}" {`);
    lines.push(`  style.stroke: "${gColor}"`);
    lines.push(`  style.stroke-dash: 4`);
    if (g.data.groupShape === 'circle') {
      lines.push('  shape: oval');
    }
    members.forEach((m, mIdx) => {
      if (assigned.has(m.id)) return;
      assigned.add(m.id);
      const mKey = makeKey('n', mIdx);
      const fullPath = `${gKey}.${mKey}`;
      nodePathMap.set(m.id, fullPath);
      const ent = m.data.entityId ? entityMap.get(m.data.entityId) : undefined;
      const label = escapeD2String(
        ent?.role ? `${ent.name} (${ent.role})` : ent?.name || m.data.title || '無題'
      );
      const mColor = ACCENT_COLORS[ent?.color ?? m.data.color ?? 'indigo']?.hex ?? '#6366f1';
      lines.push(`  ${mKey}: "${label}" { style.stroke: "${mColor}" }`);
    });
    lines.push('}');
    lines.push('');
  });

  let standaloneIdx = 1;
  for (const n of cardNodes) {
    if (assigned.has(n.id)) continue;
    const key = `node_${standaloneIdx++}`;
    nodePathMap.set(n.id, key);
    const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
    const label = escapeD2String(
      ent?.role ? `${ent.name} (${ent.role})` : ent?.name || n.data.title || '無題'
    );
    const color = ACCENT_COLORS[ent?.color ?? n.data.color ?? 'indigo']?.hex ?? '#6366f1';
    lines.push(`${key}: "${label}" { style.stroke: "${color}" }`);
  }
  lines.push('');

  for (const edge of board.edges) {
    const src = nodePathMap.get(edge.source);
    const tgt = nodePathMap.get(edge.target);
    if (!src || !tgt) continue;
    const d = edge.data;
    const rt = d?.relationType ?? 'neutral';
    const rtMeta = RELATION_TYPE_META[rt];
    const color =
      ACCENT_COLORS[d?.color ?? rtMeta.defaultColor]?.hex ?? '#64748b';
    const op =
      d?.direction === 'bidirectional' || d?.direction === 'asymmetric'
        ? '<->'
        : d?.direction === 'undirected'
        ? '--'
        : '->';
    const label =
      d?.direction === 'asymmetric' && d?.reverseLabel
        ? `${d.label || '→'} / ←${d.reverseLabel}`
        : d?.label || '';
    const labelPart = label ? `: "${escapeD2String(label)}"` : '';
    const styleProps: string[] = [
      `style.stroke: "${color}"`,
      `style.stroke-width: ${Math.max(1, d?.strength ?? 3)}`,
    ];
    if (d?.dashed || rt === 'weak') {
      styleProps.push('style.stroke-dash: 4');
    }
    lines.push(`${src} ${op} ${tgt}${labelPart} { ${styleProps.join('; ')} }`);
  }

  return lines.join('\n');
}

/**
 * Obsidian JSON Canvas 1.0 (.canvas) 書き出し
 */
export function generateObsidianCanvasJson(
  project: EcoMapProject,
  board: EcoMapBoard
): string {
  const entityMap = new Map(project.entities.map((e) => [e.id, e]));
  const colorToCanvas: Partial<Record<AccentColor, string>> = {
    rose: '1',
    amber: '2',
    emerald: '4',
    teal: '5',
    sky: '5',
    indigo: '6',
    violet: '6',
  };

  const nodes = board.nodes.map((n) => {
    const dim = getEcoNodeDimensions(n, entityMap);
    if (n.data.kind === 'group') {
      return {
        id: n.id,
        type: 'group',
        x: Math.round(n.position.x),
        y: Math.round(n.position.y),
        width: Math.round(dim.width),
        height: Math.round(dim.height),
        label: n.data.title || 'グループ',
        ...(n.data.color && colorToCanvas[n.data.color]
          ? { color: colorToCanvas[n.data.color] }
          : {}),
      };
    }

    const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
    const name = ent?.name || n.data.title || '無題';
    const aff = formatEntityAffiliations(ent, ' / ');
    const mdLines: string[] = [`### ${name}`];
    if (ent?.role) mdLines.push(`**役割**: ${ent.role}`);
    if (aff) mdLines.push(`**所属**: ${aff}`);
    if (ent?.tagline) mdLines.push(`> ${ent.tagline}`);
    if (n.data.statusNote) mdLines.push(`*メモ*: ${n.data.statusNote}`);

    const c = ent?.color ?? n.data.color;
    return {
      id: n.id,
      type: 'text',
      x: Math.round(n.position.x),
      y: Math.round(n.position.y),
      width: Math.round(dim.width),
      height: Math.round(dim.height),
      text: mdLines.join('\n'),
      ...(c && colorToCanvas[c] ? { color: colorToCanvas[c] } : {}),
    };
  });

  const edges = board.edges.map((e) => {
    const d = e.data;
    const label =
      d?.direction === 'asymmetric' && d?.reverseLabel
        ? `${d.label || '→'} / ←${d.reverseLabel}`
        : d?.label || undefined;
    return {
      id: e.id,
      fromNode: e.source,
      toNode: e.target,
      fromEnd:
        d?.direction === 'bidirectional' || d?.direction === 'asymmetric'
          ? 'arrow'
          : 'none',
      toEnd: d?.direction === 'undirected' ? 'none' : 'arrow',
      ...(label ? { label } : {}),
    };
  });

  return JSON.stringify({ nodes, edges }, null, 2);
}

/**
 * CSV 書き出し（ノード表・エッジ表）
 */
export function generateNodesCsv(
  project: EcoMapProject,
  board: EcoMapBoard
): string {
  const entityMap = new Map(project.entities.map((e) => [e.id, e]));
  const header = [
    'name',
    'kind',
    'role',
    'affiliation',
    'ageOrSpec',
    'genderOrType',
    'tagline',
    'tags',
    'statusNote',
  ];
  const rows = [header.join(',')];
  for (const n of board.nodes) {
    if (n.data.kind === 'group') continue;
    const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
    rows.push(
      [
        ent?.name || n.data.title || '',
        n.data.kind,
        ent?.role || '',
        formatEntityAffiliations(ent, '; '),
        ent?.ageOrSpec || '',
        ent?.genderOrType || '',
        ent?.tagline || '',
        (ent?.tags ?? []).join('; '),
        n.data.statusNote || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return rows.join('\n');
}

export function generateEdgesCsv(
  project: EcoMapProject,
  board: EcoMapBoard
): string {
  const entityMap = new Map(project.entities.map((e) => [e.id, e]));
  const nodeMap = new Map(board.nodes.map((n) => [n.id, n]));
  const header = [
    'source',
    'target',
    'relationType',
    'direction',
    'label',
    'reverseLabel',
    'strength',
    'description',
  ];
  const rows = [header.join(',')];
  for (const e of board.edges) {
    const src = nodeMap.get(e.source);
    const tgt = nodeMap.get(e.target);
    if (!src || !tgt) continue;
    const srcName =
      (src.data.entityId ? entityMap.get(src.data.entityId)?.name : undefined) ||
      src.data.title ||
      '';
    const tgtName =
      (tgt.data.entityId ? entityMap.get(tgt.data.entityId)?.name : undefined) ||
      tgt.data.title ||
      '';
    const d = e.data;
    rows.push(
      [
        srcName,
        tgtName,
        d?.relationType ?? 'neutral',
        d?.direction ?? 'bidirectional',
        d?.label ?? '',
        d?.reverseLabel ?? '',
        d?.strength ?? 3,
        d?.description ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return rows.join('\n');
}

/**
 * 汎用 CSV パーサー（ダブルクォート・改行対応）
 */
export function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const text = raw.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

export interface ParsedQuickNode {
  name: string;
  affiliation?: string;
  kind?: Exclude<EcoNodeKind, 'group'>;
  role?: string;
  tagline?: string;
  ageOrSpec?: string;
  genderOrType?: string;
  tags?: string[];
  genogramGender?: GenogramGender;
  isDeceased?: boolean;
  generation?: number;
}

export interface ParsedQuickEdge {
  sourceName: string;
  targetName: string;
  direction: RelationDirection;
  relationType: RelationType;
  label: string;
  reverseLabel?: string;
  strength: 1 | 2 | 3 | 4 | 5;
  genogramStyle?: GenogramEdgeStyle;
  description?: string;
}

export interface ParsedQuickImport {
  nodes: ParsedQuickNode[];
  edges: ParsedQuickEdge[];
}

const RELATION_TYPE_ALIASES: Record<string, RelationType> = {
  strong: 'strong',
  強い絆: 'strong',
  絆: 'strong',
  trust: 'trust',
  友好: 'trust',
  信頼: 'trust',
  love: 'love',
  恋愛: 'love',
  好意: 'love',
  family: 'family',
  家族: 'family',
  血縁: 'family',
  師弟: 'family',
  tension: 'tension',
  緊張: 'tension',
  対立: 'tension',
  敵対: 'tension',
  weak: 'weak',
  希薄: 'weak',
  秘密: 'weak',
  neutral: 'neutral',
  通常: 'neutral',
};

const NODE_KIND_ALIASES: Record<string, Exclude<EcoNodeKind, 'group'>> = {
  character: 'character',
  人物: 'character',
  キャラ: 'character',
  organization: 'organization',
  組織: 'organization',
  陣営: 'organization',
  place: 'place',
  場所: 'place',
  拠点: 'place',
  concept: 'concept',
  出来事: 'concept',
  note: 'note',
  メモ: 'note',
};

function splitNodeRef(token: string): { affiliation?: string; name: string } {
  const cleaned = token.trim().replace(/^["']|["']$/g, '');
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx > 0 && dotIdx < cleaned.length - 1) {
    return {
      affiliation: cleaned.slice(0, dotIdx).trim(),
      name: cleaned.slice(dotIdx + 1).trim(),
    };
  }
  return { name: cleaned };
}

/**
 * D2風テキスト一括入力パーサー
 * 例:
 *   王宮.レン <-> 騎士団.カイン: 親友 [strong, 5]
 *   レン -> アリア: 敬愛 / 心配 [love, 4]
 *   カイン -- 帝国軍: 警戒 [tension, 4]
 *   王宮.アリア (役割: 聖女)
 */
export function parseQuickRelationText(rawText: string): ParsedQuickImport {
  const nodeMap = new Map<string, ParsedQuickNode>();
  const edges: ParsedQuickEdge[] = [];

  const ensureNode = (ref: { affiliation?: string; name: string }) => {
    const key = ref.name.trim();
    if (!key) return;
    const existing = nodeMap.get(key);
    if (!existing) {
      nodeMap.set(key, {
        name: key,
        affiliation: ref.affiliation,
        kind: 'character',
      });
    } else if (ref.affiliation && !existing.affiliation) {
      existing.affiliation = ref.affiliation;
    }
  };

  const lines = rawText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    // 関係行: A <-> B, A -> B, A <- B, A -- B, A -.- B, A <--> B
    const edgeMatch = line.match(
      /^(.+?)\s*(<-->|<->|->|<-|-\.-|--)\s*([^:[\n]+)(?::\s*([^[\n]*))?(?:\[([^\]]+)\])?$/
    );
    if (edgeMatch) {
      const [, lhs, op, rhs, labelRaw, metaRaw] = edgeMatch;
      const srcRef = splitNodeRef(lhs);
      const tgtRef = splitNodeRef(rhs);
      if (!srcRef.name || !tgtRef.name) continue;
      ensureNode(srcRef);
      ensureNode(tgtRef);

      let sourceName = srcRef.name;
      let targetName = tgtRef.name;
      let direction: RelationDirection = 'bidirectional';
      if (op === '->') {
        direction = 'unidirectional';
      } else if (op === '<-') {
        direction = 'unidirectional';
        sourceName = tgtRef.name;
        targetName = srcRef.name;
      } else if (op === '--' || op === '-.-') {
        direction = 'undirected';
      }

      let label = (labelRaw ?? '').trim();
      let reverseLabel: string | undefined;
      if (label.includes('/')) {
        const parts = label.split('/').map((p) => p.trim());
        if (parts.length >= 2 && parts[0] && parts[1]) {
          direction = 'asymmetric';
          label = parts[0];
          reverseLabel = parts[1];
        }
      }

      let relationType: RelationType = op === '-.-' ? 'weak' : 'trust';
      let strength: 1 | 2 | 3 | 4 | 5 = 3;

      if (metaRaw) {
        const tokens = metaRaw.split(/[,、\s]+/).filter(Boolean);
        for (const t of tokens) {
          const lower = t.toLowerCase();
          if (RELATION_TYPE_ALIASES[lower]) {
            relationType = RELATION_TYPE_ALIASES[lower];
          } else if (/^[1-5]$/.test(t)) {
            strength = Number(t) as 1 | 2 | 3 | 4 | 5;
          }
        }
      } else if (label) {
        // ラベルから種別を緩やかに推定
        if (/敵対|対立|緊張|警戒|ライバル|憎/.test(label)) {
          relationType = 'tension';
        } else if (/恋|好意|愛|片想|想/.test(label)) {
          relationType = 'love';
        } else if (/家族|親子|兄弟|姉妹|師弟|主従|婚姻|配偶/.test(label)) {
          relationType = 'family';
        } else if (/秘密|疎遠|希薄/.test(label)) {
          relationType = 'weak';
        } else if (/親友|相棒|強い絆|信頼/.test(label)) {
          relationType = 'strong';
        }
      }

      edges.push({
        sourceName,
        targetName,
        direction,
        relationType,
        label,
        reverseLabel,
        strength,
      });
      continue;
    }

    // ノード単体行: 陣営.名前 (役割: xxx, 種別: 組織)
    const nodeMatch = line.match(/^([^:(]+?)(?:\s*\(([^)]+)\))?$/);
    if (nodeMatch) {
      const ref = splitNodeRef(nodeMatch[1]);
      if (!ref.name) continue;
      ensureNode(ref);
      const item = nodeMap.get(ref.name)!;
      if (nodeMatch[2]) {
        const attrs = nodeMatch[2].split(/[,、]/).map((s) => s.trim());
        for (const attr of attrs) {
          const [k, ...rest] = attr.split(/[:：]/);
          const v = rest.join(':').trim();
          if (!v) {
            if (NODE_KIND_ALIASES[k.toLowerCase()]) {
              item.kind = NODE_KIND_ALIASES[k.toLowerCase()];
            } else if (!item.role) {
              item.role = k;
            }
            continue;
          }
          if (/役割|職業|role/i.test(k)) item.role = v;
          else if (/種別|kind/i.test(k)) {
            item.kind = NODE_KIND_ALIASES[v.toLowerCase()] ?? item.kind;
          } else if (/特徴|一言|tagline/i.test(k)) item.tagline = v;
          else if (/所属|陣営|affiliation/i.test(k)) item.affiliation = v;
        }
      }
    }
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges,
  };
}

/**
 * CSV インポートパーサー（ノード表 / エッジ表をヘッダーから自動判別）
 */
export function parseCsvImport(rawCsv: string): ParsedQuickImport {
  const rows = parseCsvRows(rawCsv);
  if (rows.length < 2) return { nodes: [], edges: [] };

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const idx = (...names: string[]) => {
    for (const name of names) {
      const i = headers.indexOf(name.toLowerCase());
      if (i !== -1) return i;
    }
    return -1;
  };

  const srcIdx = idx('source', '起点', 'from', 'fromnode');
  const tgtIdx = idx('target', '相手', 'to', 'tonode');

  if (srcIdx !== -1 && tgtIdx !== -1) {
    // エッジ表CSV
    const typeIdx = idx('relationtype', 'type', '種別');
    const dirIdx = idx('direction', '向き');
    const labelIdx = idx('label', 'ラベル', '関係');
    const revIdx = idx('reverselabel', '逆ラベル');
    const strIdx = idx('strength', '強度');
    const descIdx = idx('description', '詳細', 'メモ');

    const nodeNames = new Set<string>();
    const edges: ParsedQuickEdge[] = [];

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const s = row[srcIdx]?.trim();
      const t = row[tgtIdx]?.trim();
      if (!s || !t) continue;
      nodeNames.add(s);
      nodeNames.add(t);

      const rtRaw = (typeIdx >= 0 ? row[typeIdx] : '')?.trim().toLowerCase();
      const relationType: RelationType =
        RELATION_TYPE_ALIASES[rtRaw] ?? 'trust';

      const dirRaw = (dirIdx >= 0 ? row[dirIdx] : '')?.trim().toLowerCase();
      const direction: RelationDirection =
        dirRaw === 'unidirectional' || dirRaw === '→'
          ? 'unidirectional'
          : dirRaw === 'asymmetric' || dirRaw === '非対称'
          ? 'asymmetric'
          : dirRaw === 'undirected' || dirRaw === '—'
          ? 'undirected'
          : 'bidirectional';

      const strNum = Number(strIdx >= 0 ? row[strIdx] : 3);
      const strength = (
        strNum >= 1 && strNum <= 5 ? Math.round(strNum) : 3
      ) as 1 | 2 | 3 | 4 | 5;

      edges.push({
        sourceName: s,
        targetName: t,
        relationType,
        direction,
        label: labelIdx >= 0 ? row[labelIdx] ?? '' : '',
        reverseLabel: revIdx >= 0 && row[revIdx] ? row[revIdx] : undefined,
        strength,
        description: descIdx >= 0 && row[descIdx] ? row[descIdx] : undefined,
      });
    }

    return {
      nodes: Array.from(nodeNames).map((name) => ({ name, kind: 'character' })),
      edges,
    };
  }

  // ノード表CSV
  const nameIdx = idx('name', '名前', 'キャラクター名', '氏名', 'title');
  const kindIdx = idx('kind', '種別');
  const roleIdx = idx('role', '役割', '職業', '続柄');
  const affIdx = idx('affiliation', '所属', '陣営');
  const ageIdx = idx('ageorspec', '年齢', '種族');
  const genderIdx = idx('genderortype', '性別', '属性');
  const tagLineIdx = idx('tagline', '特徴', '一言');
  const tagsIdx = idx('tags', 'タグ');

  const nodes: ParsedQuickNode[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const name = (nameIdx >= 0 ? row[nameIdx] : row[0])?.trim();
    if (!name) continue;
    const kindRaw = (kindIdx >= 0 ? row[kindIdx] : '')?.trim().toLowerCase();
    nodes.push({
      name,
      kind: NODE_KIND_ALIASES[kindRaw] ?? 'character',
      role: roleIdx >= 0 ? row[roleIdx] : undefined,
      affiliation: affIdx >= 0 ? row[affIdx] : undefined,
      ageOrSpec: ageIdx >= 0 ? row[ageIdx] : undefined,
      genderOrType: genderIdx >= 0 ? row[genderIdx] : undefined,
      tagline: tagLineIdx >= 0 ? row[tagLineIdx] : undefined,
      tags:
        tagsIdx >= 0 && row[tagsIdx]
          ? row[tagsIdx]
              .split(/[;；,、]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
    });
  }

  return { nodes, edges: [] };
}

/**
 * GEDCOM 5.5.1 (.ged) 書き出し
 */
export function generateGedcom(
  project: EcoMapProject,
  board: EcoMapBoard
): string {
  const entityMap = new Map(project.entities.map((e) => [e.id, e]));
  const charNodes = board.nodes.filter((n) => n.data.kind === 'character');
  const nodeToIndi = new Map<string, string>();
  const lines: string[] = [
    '0 HEAD',
    '1 SOUR BondWeaver',
    '2 NAME BondWeaver EcoMap',
    '1 GEDC',
    '2 VERS 5.5.1',
    '2 FORM LINEAGE-LINKED',
    '1 CHAR UTF-8',
  ];

  charNodes.forEach((n, i) => {
    const id = `@I${i + 1}@`;
    nodeToIndi.set(n.id, id);
    const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
    const name = ent?.name || n.data.title || `Person ${i + 1}`;
    lines.push(`0 ${id} INDI`);
    lines.push(`1 NAME ${name}`);
    const sex =
      ent?.genogramGender === 'male'
        ? 'M'
        : ent?.genogramGender === 'female'
        ? 'F'
        : 'U';
    lines.push(`1 SEX ${sex}`);
    if (ent?.isDeceased) {
      lines.push('1 DEAT Y');
    }
    if (ent?.role || ent?.tagline) {
      lines.push(`1 NOTE ${[ent.role, ent.tagline].filter(Boolean).join(' / ')}`);
    }
  });

  // 婚姻・同棲・離婚・別居エッジと親子エッジから FAM レコードを生成
  let famIdx = 1;
  const spouseEdges = board.edges.filter((e) => {
    const gs = e.data?.genogramStyle;
    return (
      gs === 'marriage' ||
      gs === 'cohabitation' ||
      gs === 'separation' ||
      gs === 'divorce'
    );
  });
  const parentChildEdges = board.edges.filter(
    (e) =>
      e.data?.genogramStyle === 'parent_child' ||
      e.data?.genogramStyle === 'adoptive'
  );

  const usedChildEdges = new Set<string>();

  for (const se of spouseEdges) {
    const h = nodeToIndi.get(se.source);
    const w = nodeToIndi.get(se.target);
    if (!h || !w) continue;
    lines.push(`0 @F${famIdx++}@ FAM`);
    lines.push(`1 HUSB ${h}`);
    lines.push(`1 WIFE ${w}`);
    if (se.data?.genogramStyle === 'divorce') {
      lines.push('1 DIV Y');
    }
    for (const pc of parentChildEdges) {
      if (pc.source === se.source || pc.source === se.target) {
        const ch = nodeToIndi.get(pc.target);
        if (ch && !usedChildEdges.has(pc.id)) {
          usedChildEdges.add(pc.id);
          lines.push(`1 CHIL ${ch}`);
        }
      }
    }
  }

  // 単親の親子関係
  for (const pc of parentChildEdges) {
    if (usedChildEdges.has(pc.id)) continue;
    const p = nodeToIndi.get(pc.source);
    const c = nodeToIndi.get(pc.target);
    if (!p || !c) continue;
    lines.push(`0 @F${famIdx++}@ FAM`);
    lines.push(`1 HUSB ${p}`);
    lines.push(`1 CHIL ${c}`);
  }

  lines.push('0 TRLR');
  return lines.join('\n');
}

/**
 * GEDCOM (.ged) インポートパーサー
 */
export function parseGedcomImport(rawGed: string): ParsedQuickImport {
  interface IndiRec {
    id: string;
    name: string;
    sex: GenogramGender;
    deceased: boolean;
    note?: string;
    generation?: number;
  }
  interface FamRec {
    husb?: string;
    wife?: string;
    children: string[];
    divorced: boolean;
  }

  const indis = new Map<string, IndiRec>();
  const fams: FamRec[] = [];

  let curIndi: IndiRec | null = null;
  let curFam: FamRec | null = null;

  for (const rawLine of rawGed.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(/^(\d+)\s+(@[^@]+@|\S+)(?:\s+(.*))?$/);
    if (!m) continue;
    const level = Number(m[1]);
    const tagOrId = m[2];
    const rest = (m[3] ?? '').trim();

    if (level === 0) {
      curIndi = null;
      curFam = null;
      if (tagOrId.startsWith('@') && rest === 'INDI') {
        curIndi = { id: tagOrId, name: tagOrId, sex: 'unknown', deceased: false };
        indis.set(tagOrId, curIndi);
      } else if (tagOrId.startsWith('@') && rest === 'FAM') {
        curFam = { children: [], divorced: false };
        fams.push(curFam);
      }
      continue;
    }

    if (curIndi && level === 1) {
      if (tagOrId === 'NAME') {
        curIndi.name = rest.replace(/\//g, '').trim() || curIndi.id;
      } else if (tagOrId === 'SEX') {
        curIndi.sex =
          rest.toUpperCase() === 'M'
            ? 'male'
            : rest.toUpperCase() === 'F'
            ? 'female'
            : 'other';
      } else if (tagOrId === 'DEAT') {
        curIndi.deceased = true;
      } else if (tagOrId === 'NOTE') {
        curIndi.note = rest;
      }
    } else if (curFam && level === 1) {
      if (tagOrId === 'HUSB') curFam.husb = rest;
      else if (tagOrId === 'WIFE') curFam.wife = rest;
      else if (tagOrId === 'CHIL') curFam.children.push(rest);
      else if (tagOrId === 'DIV') curFam.divorced = true;
    }
  }

  // BFSで世代番号を推定（親→子で +1）
  const childIds = new Set<string>();
  for (const f of fams) {
    for (const c of f.children) childIds.add(c);
  }
  const roots = Array.from(indis.keys()).filter((id) => !childIds.has(id));
  const genMap = new Map<string, number>();
  const queue: { id: string; gen: number }[] = roots.map((id) => ({
    id,
    gen: -1,
  }));
  while (queue.length > 0) {
    const { id, gen } = queue.shift()!;
    if (genMap.has(id)) continue;
    genMap.set(id, Math.max(-2, Math.min(2, gen)));
    for (const f of fams) {
      if (f.husb === id || f.wife === id) {
        const spouse = f.husb === id ? f.wife : f.husb;
        if (spouse && !genMap.has(spouse)) {
          queue.push({ id: spouse, gen });
        }
        for (const c of f.children) {
          if (!genMap.has(c)) {
            queue.push({ id: c, gen: gen + 1 });
          }
        }
      }
    }
  }

  const nodes: ParsedQuickNode[] = Array.from(indis.values()).map((r) => ({
    name: r.name,
    kind: 'character',
    genogramGender: r.sex,
    isDeceased: r.deceased,
    generation: genMap.get(r.id) ?? 0,
    tagline: r.note,
  }));

  const edges: ParsedQuickEdge[] = [];
  for (const f of fams) {
    const husb = f.husb ? indis.get(f.husb) : undefined;
    const wife = f.wife ? indis.get(f.wife) : undefined;
    if (husb && wife) {
      edges.push({
        sourceName: husb.name,
        targetName: wife.name,
        direction: 'undirected',
        relationType: 'family',
        label: f.divorced ? '離婚' : '婚姻',
        strength: f.divorced ? 2 : 4,
        genogramStyle: f.divorced ? 'divorce' : 'marriage',
      });
    }
    const primaryParent = husb ?? wife;
    if (primaryParent) {
      for (const cid of f.children) {
        const child = indis.get(cid);
        if (!child) continue;
        edges.push({
          sourceName: primaryParent.name,
          targetName: child.name,
          direction: 'unidirectional',
          relationType: 'family',
          label: '親子',
          strength: 4,
          genogramStyle: 'parent_child',
        });
      }
    }
  }

  return { nodes, edges };
}
