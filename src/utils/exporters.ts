import { toPng, toSvg } from 'html-to-image';
import { getNodesBounds, getViewportForBounds } from '@xyflow/react';
import type {
  AppEcoEdge,
  AppEcoNode,
  EcoMapBoard,
  EcoMapProject,
  EntityProfile,
  SuiteExportEnvelope,
} from '../types/ecomap';
import { ECO_NODE_KIND_META, RELATION_TYPE_META } from './colors';
import {
  collectUsedLegendEntries,
  type LegendEntry,
} from '../components/canvas/MapLegend';
import { formatEntityAffiliations } from './affiliations';
import {
  embedProjectInPngDataUrl,
  embedProjectInSvgString,
} from './imageEmbed';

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
    const affText = formatEntityAffiliations(entity, ' / ');
    if (affText) attrs.push(`**${project.affiliationLabel}**: ${affText}`);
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

function drawLegendOnCanvas(
  ctx: CanvasRenderingContext2D,
  entries: LegendEntry[],
  canvasWidth: number,
  canvasHeight: number,
  pixelRatio: number,
  isLight: boolean
) {
  if (entries.length === 0) return;
  const s = pixelRatio;
  const padX = 14 * s;
  const padY = 10 * s;
  const rowH = 20 * s;
  const headerH = 22 * s;
  const boxW = 190 * s;
  const boxH = headerH + entries.length * rowH + padY * 2;
  const margin = 20 * s;
  const x = canvasWidth - boxW - margin;
  const y = canvasHeight - boxH - margin;

  ctx.save();
  // 背景ボックス
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.94)' : 'rgba(15,23,42,0.92)';
  ctx.strokeStyle = isLight ? '#cbd5e1' : '#334155';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 10 * s);
  ctx.fill();
  ctx.stroke();

  // タイトル
  ctx.fillStyle = isLight ? '#334155' : '#e2e8f0';
  ctx.font = `bold ${11 * s}px sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText('凡例', x + padX, y + padY + headerH / 2 - 2 * s);

  // 区切り線
  ctx.strokeStyle = isLight ? '#e2e8f0' : '#1e293b';
  ctx.beginPath();
  ctx.moveTo(x + padX, y + padY + headerH);
  ctx.lineTo(x + boxW - padX, y + padY + headerH);
  ctx.stroke();

  // 各項目
  entries.forEach((entry, idx) => {
    const ry = y + padY + headerH + idx * rowH + rowH / 2 + 2 * s;
    const lx1 = x + padX;
    const lx2 = x + padX + 28 * s;

    ctx.save();
    ctx.strokeStyle = entry.colorHex;
    ctx.lineWidth = 2.2 * s;
    ctx.setLineDash(entry.dashed ? [4 * s, 3 * s] : []);
    ctx.beginPath();
    if (entry.zigzag) {
      ctx.moveTo(lx1, ry);
      const segs = 6;
      const step = (lx2 - lx1) / segs;
      for (let i = 1; i < segs; i++) {
        ctx.lineTo(lx1 + i * step, ry + (i % 2 === 0 ? 3.5 * s : -3.5 * s));
      }
      ctx.lineTo(lx2, ry);
    } else if (entry.genogramStyle === 'close') {
      ctx.lineWidth = 1.6 * s;
      ctx.moveTo(lx1, ry - 2 * s);
      ctx.lineTo(lx2, ry - 2 * s);
      ctx.moveTo(lx1, ry + 2 * s);
      ctx.lineTo(lx2, ry + 2 * s);
    } else if (entry.genogramStyle === 'fused') {
      ctx.lineWidth = 1.3 * s;
      ctx.moveTo(lx1, ry - 3 * s);
      ctx.lineTo(lx2, ry - 3 * s);
      ctx.moveTo(lx1, ry);
      ctx.lineTo(lx2, ry);
      ctx.moveTo(lx1, ry + 3 * s);
      ctx.lineTo(lx2, ry + 3 * s);
    } else {
      ctx.moveTo(lx1, ry);
      ctx.lineTo(lx2, ry);
    }
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = isLight ? '#1e293b' : '#f1f5f9';
    ctx.font = `500 ${11 * s}px sans-serif`;
    ctx.fillText(entry.label, lx2 + 10 * s, ry);
  });

  ctx.restore();
}

function buildLegendSvgSnippet(
  entries: LegendEntry[],
  imageWidth: number,
  imageHeight: number,
  isLight: boolean
): string {
  if (entries.length === 0) return '';
  const padX = 14;
  const padY = 10;
  const rowH = 20;
  const headerH = 22;
  const boxW = 190;
  const boxH = headerH + entries.length * rowH + padY * 2;
  const x = imageWidth - boxW - 20;
  const y = imageHeight - boxH - 20;
  const bg = isLight ? 'rgba(255,255,255,0.94)' : 'rgba(15,23,42,0.92)';
  const border = isLight ? '#cbd5e1' : '#334155';
  const titleColor = isLight ? '#334155' : '#e2e8f0';
  const textColor = isLight ? '#1e293b' : '#f1f5f9';
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const rows = entries
    .map((entry, idx) => {
      const ry = y + padY + headerH + idx * rowH + rowH / 2 + 2;
      const lx1 = x + padX;
      const lx2 = x + padX + 28;
      let lineSvg = `<line x1="${lx1}" y1="${ry}" x2="${lx2}" y2="${ry}" stroke="${entry.colorHex}" stroke-width="2.2"${
        entry.dashed ? ' stroke-dasharray="4 3"' : ''
      } />`;
      if (entry.zigzag) {
        lineSvg = `<path d="M ${lx1} ${ry} L ${lx1 + 5} ${ry - 3.5} L ${lx1 + 10} ${ry + 3.5} L ${lx1 + 15} ${ry - 3.5} L ${lx1 + 20} ${ry + 3.5} L ${lx2} ${ry}" fill="none" stroke="${entry.colorHex}" stroke-width="2" />`;
      } else if (entry.genogramStyle === 'close') {
        lineSvg = `<line x1="${lx1}" y1="${ry - 2}" x2="${lx2}" y2="${ry - 2}" stroke="${entry.colorHex}" stroke-width="1.6" /><line x1="${lx1}" y1="${ry + 2}" x2="${lx2}" y2="${ry + 2}" stroke="${entry.colorHex}" stroke-width="1.6" />`;
      } else if (entry.genogramStyle === 'fused') {
        lineSvg = `<line x1="${lx1}" y1="${ry - 3}" x2="${lx2}" y2="${ry - 3}" stroke="${entry.colorHex}" stroke-width="1.3" /><line x1="${lx1}" y1="${ry}" x2="${lx2}" y2="${ry}" stroke="${entry.colorHex}" stroke-width="1.3" /><line x1="${lx1}" y1="${ry + 3}" x2="${lx2}" y2="${ry + 3}" stroke="${entry.colorHex}" stroke-width="1.3" />`;
      }
      return `${lineSvg}<text x="${lx2 + 10}" y="${ry + 4}" font-size="11" font-family="sans-serif" fill="${textColor}">${esc(entry.label)}</text>`;
    })
    .join('');

  return `<g>
    <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="10" fill="${bg}" stroke="${border}" stroke-width="1.2" />
    <text x="${x + padX}" y="${y + padY + 13}" font-size="11" font-weight="bold" font-family="sans-serif" fill="${titleColor}">凡例</text>
    ${rows}
  </g>`;
}

export async function exportBoardAsImage(
  canvasWrapperEl: HTMLElement,
  nodes: AppEcoNode[],
  filenameBase: string,
  format: 'png' | 'svg',
  backgroundColor = '#020617',
  optionsExtra?: {
    edges?: AppEcoEdge[];
    includeLegend?: boolean;
    isLight?: boolean;
    embedProject?: EcoMapProject;
  }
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

  const pixelRatio = format === 'png' ? 2 : 1;
  const options = {
    backgroundColor,
    width: imageWidth,
    height: imageHeight,
    pixelRatio,
    style: {
      width: `${imageWidth}px`,
      height: `${imageHeight}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
    },
  };

  let dataUrl =
    format === 'png'
      ? await toPng(viewportEl, options)
      : await toSvg(viewportEl, options);

  const legendEntries =
    optionsExtra?.includeLegend !== false && optionsExtra?.edges
      ? collectUsedLegendEntries(optionsExtra.edges)
      : [];

  if (legendEntries.length > 0) {
    const isLight = Boolean(optionsExtra?.isLight);
    if (format === 'png') {
      dataUrl = await new Promise<string>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0);
          drawLegendOnCanvas(
            ctx,
            legendEntries,
            canvas.width,
            canvas.height,
            pixelRatio,
            isLight
          );
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      });
    } else if (format === 'svg' && dataUrl.startsWith('data:image/svg+xml')) {
      try {
        const commaIdx = dataUrl.indexOf(',');
        const header = dataUrl.slice(0, commaIdx + 1);
        const body = decodeURIComponent(dataUrl.slice(commaIdx + 1));
        const snippet = buildLegendSvgSnippet(
          legendEntries,
          imageWidth,
          imageHeight,
          isLight
        );
        const updated = body.replace(/<\/svg>\s*$/i, `${snippet}</svg>`);
        dataUrl = header + encodeURIComponent(updated);
      } catch {
        // 凡例合成失敗時は元SVGをそのまま出力
      }
    }
  }

  if (optionsExtra?.embedProject) {
    if (format === 'png') {
      dataUrl = embedProjectInPngDataUrl(dataUrl, optionsExtra.embedProject);
    } else if (format === 'svg' && dataUrl.startsWith('data:image/svg+xml')) {
      try {
        const commaIdx = dataUrl.indexOf(',');
        const header = dataUrl.slice(0, commaIdx + 1);
        const body = decodeURIComponent(dataUrl.slice(commaIdx + 1));
        const updated = embedProjectInSvgString(body, optionsExtra.embedProject);
        dataUrl = header + encodeURIComponent(updated);
      } catch {
        // 埋め込み失敗時は元SVGをそのまま出力
      }
    }
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${filenameBase}.${format}`;
  a.click();
}
