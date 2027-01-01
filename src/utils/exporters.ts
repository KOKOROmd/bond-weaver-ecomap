import { toPng, toSvg } from 'html-to-image';
import { getNodesBounds, getViewportForBounds } from '@xyflow/react';
import type {
  AppEcoNode,
  EcoMapBoard,
  EcoMapProject,
  EntityProfile,
  SuiteExportEnvelope,
} from '../types/ecomap';
import { ECO_NODE_KIND_META, RELATION_TYPE_META } from './colors';

function sanitizeMermaid(text: string): string {
  return text.replace(/"/g, '”').replace(/\r?\n/g, ' ').trim();
}

export function resolveNodeDisplayName(
  node: AppEcoNode,
  entityMap: Map<string, EntityProfile>
): string {
  const entity = node.data.entityId ? entityMap.get(node.data.entityId) : undefined;
  return entity?.name || node.data.title || '（無題）';
}

export function generateBoardMarkdown(
  project: EcoMapProject,
  board: EcoMapBoard,
  includeMermaid = true
): string {
  const entityMap = new Map(project.entities.map((e) => [e.id, e]));
  const lines: string[] = [];

  lines.push(`## ${board.name}`);
  lines.push('');

  const meta: string[] = [];
  if (board.category) meta.push(`- **分類**: ${board.category}`);
  if (board.eraOrScope) meta.push(`- **${project.eraLabel}**: ${board.eraOrScope}`);
  if (board.description) meta.push(`- **概要**: ${board.description}`);
  if (meta.length > 0) {
    lines.push(...meta, '');
  }

  const cardNodes = board.nodes.filter((n) => n.data.kind !== 'group');

  if (includeMermaid && cardNodes.length > 0) {
    lines.push('### 相関図 (Mermaid)');
    lines.push('');
    lines.push('```mermaid');
    lines.push('graph LR');

    const safeIdMap = new Map<string, string>();
    cardNodes.forEach((n, idx) => {
      const safeId = `E${idx + 1}`;
      safeIdMap.set(n.id, safeId);
      const entity = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
      const name = sanitizeMermaid(entity?.name || n.data.title || '無題');
      const role = entity?.role ? ` / ${sanitizeMermaid(entity.role)}` : '';
      const label = `${name}${role}`;

      if (n.data.kind === 'organization') {
        lines.push(`  ${safeId}[["${label}"]]`);
      } else if (n.data.kind === 'place' || n.data.kind === 'concept') {
        lines.push(`  ${safeId}(["${label}"])`);
      } else {
        lines.push(`  ${safeId}["${label}"]`);
      }
    });

    for (const edge of board.edges) {
      const src = safeIdMap.get(edge.source);
      const tgt = safeIdMap.get(edge.target);
      if (!src || !tgt) continue;
      const d = edge.data;
      const lbl = d?.label ? sanitizeMermaid(d.label) : '';
      const rev = d?.reverseLabel ? sanitizeMermaid(d.reverseLabel) : '';
      const combined =
        d?.direction === 'asymmetric' && rev
          ? `${lbl || '→'} / ←${rev}`
          : lbl;

      const isDashed = d?.dashed || d?.relationType === 'weak';
      const arrow =
        d?.direction === 'bidirectional' || d?.direction === 'asymmetric'
          ? isDashed
            ? '<-.->'
            : '<-->'
          : d?.direction === 'undirected'
          ? isDashed
            ? '-.-'
            : '---'
          : isDashed
          ? '-.->'
          : '-->';

      if (combined) {
        lines.push(`  ${src} ${arrow}|"${combined}"| ${tgt}`);
      } else {
        lines.push(`  ${src} ${arrow} ${tgt}`);
      }
    }

    lines.push('```');
    lines.push('');
  }

  // 関係性一覧テーブル
  if (board.edges.length > 0) {
    lines.push('### 関係性一覧');
    lines.push('');
    lines.push('| 起点 | 向き | 相手 | 種別 | ラベル | 強度 | 詳細メモ |');
    lines.push('| --- | :---: | --- | --- | --- | :---: | --- |');

    const nodeMap = new Map(board.nodes.map((n) => [n.id, n]));
    for (const edge of board.edges) {
      const srcNode = nodeMap.get(edge.source);
      const tgtNode = nodeMap.get(edge.target);
      if (!srcNode || !tgtNode) continue;

      const srcName = resolveNodeDisplayName(srcNode, entityMap);
      const tgtName = resolveNodeDisplayName(tgtNode, entityMap);
      const d = edge.data;
      const dirSym =
        d?.direction === 'bidirectional'
          ? '⇄'
          : d?.direction === 'asymmetric'
          ? '⇄(非対称)'
          : d?.direction === 'undirected'
          ? '—'
          : '→';
      const typeLabel =
        RELATION_TYPE_META[d?.relationType ?? 'neutral']?.shortLabel ?? '通常';
      const labelText =
        d?.direction === 'asymmetric' && d?.reverseLabel
          ? `→:${d.label || '-'} / ←:${d.reverseLabel}`
          : d?.label || '-';
      const strengthText = '★'.repeat(d?.strength ?? 3);
      const desc = (d?.description ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '｜');

      lines.push(
        `| ${srcName} | ${dirSym} | ${tgtName} | ${typeLabel} | ${labelText} | ${strengthText} | ${desc} |`
      );
    }
    lines.push('');
  }

  // 登場エンティティのボード固有メモ
  const notesOnBoard = cardNodes.filter((n) => n.data.statusNote?.trim());
  if (notesOnBoard.length > 0) {
    lines.push('### このマップ時点の個別メモ');
    lines.push('');
    for (const n of notesOnBoard) {
      const name = resolveNodeDisplayName(n, entityMap);
      lines.push(`- **${name}**: ${n.data.statusNote?.replace(/\r?\n/g, ' ')}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function generateCharacterSheetMarkdown(project: EcoMapProject): string {
  const lines: string[] = [];
  lines.push('## キャラクター・要素設定資料集');
  lines.push('');

  for (const entity of project.entities) {
    const kindLabel = ECO_NODE_KIND_META[entity.kind]?.shortLabel ?? entity.kind;
    const rubyPart = entity.ruby ? `（${entity.ruby}）` : '';
    lines.push(`### ${entity.avatarEmoji ? `${entity.avatarEmoji} ` : ''}${entity.name}${rubyPart} [${kindLabel}]`);

    const attrs: string[] = [];
    if (entity.affiliation) attrs.push(`**${project.affiliationLabel}**: ${entity.affiliation}`);
    if (entity.role) attrs.push(`**${project.roleLabel}**: ${entity.role}`);
    if (entity.ageOrSpec) attrs.push(`**年齢/種族**: ${entity.ageOrSpec}`);
    if (entity.genderOrType) attrs.push(`**性別/属性**: ${entity.genderOrType}`);
    if (attrs.length > 0) {
      lines.push(`- ${attrs.join(' ｜ ')}`);
    }

    if (entity.tagline) {
      lines.push(`- **特徴・一言**: ${entity.tagline}`);
    }

    if (entity.tags.length > 0) {
      lines.push(`- **タグ**: ${entity.tags.map((t) => `#${t}`).join(' ')}`);
    }

    for (const cf of project.customFields) {
      const val = entity.customValues?.[cf.id];
      if (val !== undefined && val !== '' && val !== false) {
        const display = typeof val === 'boolean' ? 'ON' : String(val);
        lines.push(`- **${cf.name}**: ${display}`);
      }
    }

    if (entity.bio) {
      lines.push(`- **詳細設定**: ${entity.bio.replace(/\r?\n/g, ' ')}`);
    }

    lines.push('');
  }

  return lines.join('\n');
}

export function generateProjectMarkdown(
  project: EcoMapProject,
  scope: 'active' | 'all',
  includeMermaid = true,
  includeCharacterSheet = true
): string {
  const header: string[] = [`# ${project.name}`, ''];
  if (project.subtitle) {
    header.push(`> ${project.subtitle}`, '');
  }

  const targetBoards =
    scope === 'active'
      ? project.boards.filter((b) => b.id === project.activeBoardId)
      : project.boards;

  const sections = targetBoards.map((b) =>
    generateBoardMarkdown(project, b, includeMermaid)
  );

  if (includeCharacterSheet && project.entities.length > 0) {
    sections.push(generateCharacterSheetMarkdown(project));
  }

  return [...header, ...sections.join('\n---\n\n').split('\n')].join('\n');
}

export function createExportJsonString(project: EcoMapProject): string {
  const envelope: SuiteExportEnvelope<EcoMapProject> = {
    schemaVersion: 1,
    tool: 'bond-weaver-ecomap',
    moduleType: 'ecomap',
    exportedAt: new Date().toISOString(),
    project,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseImportedProjectJson(rawText: string): EcoMapProject | null {
  try {
    const parsed = JSON.parse(rawText);
    // エンベロープ形式
    if (
      parsed &&
      parsed.project &&
      Array.isArray(parsed.project.boards) &&
      Array.isArray(parsed.project.entities)
    ) {
      return parsed.project as EcoMapProject;
    }
    // 直接プロジェクト形式
    if (
      parsed &&
      Array.isArray(parsed.boards) &&
      Array.isArray(parsed.entities) &&
      parsed.name
    ) {
      return parsed as EcoMapProject;
    }
    return null;
  } catch {
    return null;
  }
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportBoardAsImage(
  canvasWrapperEl: HTMLElement,
  nodes: AppEcoNode[],
  filenameBase: string,
  format: 'png' | 'svg',
  backgroundColor = '#020617'
): Promise<void> {
  const viewportEl = canvasWrapperEl.querySelector(
    '.react-flow__viewport'
  ) as HTMLElement | null;
  if (!viewportEl || nodes.length === 0) {
    throw new Error('書き出し対象のノードが存在しません。');
  }

  const bounds = getNodesBounds(nodes);
  const padding = 80;
  const imageWidth = Math.max(960, Math.min(4200, Math.round(bounds.width + padding * 2)));
  const imageHeight = Math.max(640, Math.min(4200, Math.round(bounds.height + padding * 2)));

  const viewport = getViewportForBounds(
    bounds,
    imageWidth,
    imageHeight,
    0.25,
    1.5,
    0.1
  );

  const options = {
    backgroundColor,
    width: imageWidth,
    height: imageHeight,
    pixelRatio: format === 'png' ? 2 : 1,
    style: {
      width: `${imageWidth}px`,
      height: `${imageHeight}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
    },
  };

  const dataUrl =
    format === 'png'
      ? await toPng(viewportEl, options)
      : await toSvg(viewportEl, options);

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${filenameBase}.${format}`;
  a.click();
}
