import React, { useMemo, useState } from 'react';
import { BookMarked, ChevronDown, ChevronUp } from 'lucide-react';
import type {
  AppEcoEdge,
  GenogramEdgeStyle,
  RelationType,
} from '../../types/ecomap';
import {
  ACCENT_COLORS,
  GENOGRAM_EDGE_STYLE_META,
  RELATION_TYPE_META,
  UI_THEMES,
} from '../../utils/colors';
import { useEcoMapStore } from '../../store/useEcoMapStore';

const LEGEND_COLLAPSED_KEY = 'bondweaver_legend_collapsed_v1';

export interface LegendEntry {
  key: string;
  label: string;
  colorHex: string;
  kind: 'relation' | 'genogram';
  dashed?: boolean;
  zigzag?: boolean;
  genogramStyle?: GenogramEdgeStyle;
}

/**
 * 現在のボードで実際に使用されている関係種別とジェノグラム記号だけを抽出する
 */
export function collectUsedLegendEntries(edges: AppEcoEdge[]): LegendEntry[] {
  const relSet = new Set<RelationType>();
  const genoSet = new Set<GenogramEdgeStyle>();

  for (const e of edges) {
    const gs = e.data?.genogramStyle;
    if (gs && gs !== 'none') {
      genoSet.add(gs);
    } else if (e.data?.relationType) {
      relSet.add(e.data.relationType);
    }
  }

  const entries: LegendEntry[] = [];
  const relOrder: RelationType[] = [
    'strong',
    'trust',
    'love',
    'family',
    'tension',
    'weak',
    'neutral',
  ];
  for (const rt of relOrder) {
    if (!relSet.has(rt)) continue;
    const meta = RELATION_TYPE_META[rt];
    entries.push({
      key: `rel:${rt}`,
      label: meta.shortLabel,
      colorHex: ACCENT_COLORS[meta.defaultColor].hex,
      kind: 'relation',
      dashed: meta.defaultDashed,
      zigzag: meta.defaultZigzag,
    });
  }

  const genoOrder: GenogramEdgeStyle[] = [
    'marriage',
    'cohabitation',
    'separation',
    'divorce',
    'parent_child',
    'adoptive',
    'close',
    'fused',
    'cutoff',
  ];
  for (const gs of genoOrder) {
    if (!genoSet.has(gs)) continue;
    const meta = GENOGRAM_EDGE_STYLE_META[gs];
    entries.push({
      key: `geno:${gs}`,
      label: meta.shortLabel,
      colorHex: ACCENT_COLORS[meta.defaultColor].hex,
      kind: 'genogram',
      dashed: meta.defaultDashed,
      genogramStyle: gs,
    });
  }

  return entries;
}

const LegendLinePreview: React.FC<{ entry: LegendEntry }> = ({ entry }) => {
  const c = entry.colorHex;
  if (entry.zigzag) {
    return (
      <svg width="30" height="12" viewBox="0 0 30 12" className="shrink-0">
        <path
          d="M 1 6 L 5 2 L 9 10 L 13 2 L 17 10 L 21 2 L 25 10 L 29 6"
          fill="none"
          stroke={c}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (entry.genogramStyle === 'close') {
    return (
      <svg width="30" height="12" viewBox="0 0 30 12" className="shrink-0">
        <line x1="1" y1="4" x2="29" y2="4" stroke={c} strokeWidth="1.8" />
        <line x1="1" y1="8" x2="29" y2="8" stroke={c} strokeWidth="1.8" />
      </svg>
    );
  }
  if (entry.genogramStyle === 'fused') {
    return (
      <svg width="30" height="12" viewBox="0 0 30 12" className="shrink-0">
        <line x1="1" y1="2.5" x2="29" y2="2.5" stroke={c} strokeWidth="1.5" />
        <line x1="1" y1="6" x2="29" y2="6" stroke={c} strokeWidth="1.5" />
        <line x1="1" y1="9.5" x2="29" y2="9.5" stroke={c} strokeWidth="1.5" />
      </svg>
    );
  }
  if (entry.genogramStyle === 'separation') {
    return (
      <svg width="30" height="12" viewBox="0 0 30 12" className="shrink-0">
        <line x1="1" y1="6" x2="29" y2="6" stroke={c} strokeWidth="2" />
        <line x1="12" y1="11" x2="18" y2="1" stroke={c} strokeWidth="2" />
      </svg>
    );
  }
  if (entry.genogramStyle === 'divorce') {
    return (
      <svg width="30" height="12" viewBox="0 0 30 12" className="shrink-0">
        <line x1="1" y1="6" x2="29" y2="6" stroke={c} strokeWidth="2" />
        <line x1="10" y1="11" x2="15" y2="1" stroke={c} strokeWidth="2" />
        <line x1="15" y1="11" x2="20" y2="1" stroke={c} strokeWidth="2" />
      </svg>
    );
  }
  if (entry.genogramStyle === 'cutoff') {
    return (
      <svg width="30" height="12" viewBox="0 0 30 12" className="shrink-0">
        <line x1="1" y1="6" x2="12" y2="6" stroke={c} strokeWidth="2" />
        <line x1="18" y1="6" x2="29" y2="6" stroke={c} strokeWidth="2" />
        <line x1="12.5" y1="1" x2="12.5" y2="11" stroke={c} strokeWidth="2" />
        <line x1="17.5" y1="1" x2="17.5" y2="11" stroke={c} strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg width="30" height="12" viewBox="0 0 30 12" className="shrink-0">
      <line
        x1="1"
        y1="6"
        x2="29"
        y2="6"
        stroke={c}
        strokeWidth="2.2"
        strokeDasharray={entry.dashed ? '4 3' : undefined}
      />
    </svg>
  );
};

interface MapLegendProps {
  edges: AppEcoEdge[];
}

export const MapLegend: React.FC<MapLegendProps> = ({ edges }) => {
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];
  const isLight = palette.isLight;

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LEGEND_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const entries = useMemo(() => collectUsedLegendEntries(edges), [edges]);
  if (entries.length === 0) return null;

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LEGEND_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  return (
    <div
      className={`absolute left-3 top-3 z-20 max-w-[240px] overflow-hidden rounded-xl border shadow-lg select-none transition-colors ${
        isLight
          ? uiTheme === 'paper'
            ? 'border-[#d6d0c0] bg-[#faf7ef]/95 text-stone-800'
            : 'border-slate-300 bg-white/95 text-slate-800'
          : 'border-slate-700/80 bg-slate-900/92 text-slate-100'
      }`}
    >
      <button
        type="button"
        onClick={toggle}
        className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-[10.5px] font-bold transition ${
          collapsed ? '' : 'border-b'
        } ${
          isLight
            ? uiTheme === 'paper'
              ? 'border-[#e4dfd0] hover:bg-[#f3eee2]'
              : 'border-slate-200 hover:bg-slate-50'
            : 'border-slate-800 hover:bg-slate-800/70'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <BookMarked className="h-3 w-3 text-indigo-500" />
          <span>凡例 ({entries.length})</span>
        </span>
        {collapsed ? (
          <ChevronDown className="h-3 w-3 opacity-70" />
        ) : (
          <ChevronUp className="h-3 w-3 opacity-70" />
        )}
      </button>

      {!collapsed && (
        <div className="grid grid-cols-1 gap-1 px-2.5 py-2 text-[10.5px]">
          {entries.map((entry) => (
            <div key={entry.key} className="flex items-center gap-2">
              <LegendLinePreview entry={entry} />
              <span className="truncate font-medium">{entry.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
