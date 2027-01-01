import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  ConnectionMode,
  MarkerType,
  SelectionMode,
  useReactFlow,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowLeftRight,
  BoxSelect,
  Building2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  GripHorizontal,
  Layers,
  Link2,
  MapPin,
  Maximize,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { CharacterCardNode } from '../nodes/CharacterCardNode';
import { GroupFrameNode } from '../nodes/GroupFrameNode';
import { RelationEdge, type EdgeRenderMeta } from '../edges/RelationEdge';
import { MapLegend } from './MapLegend';
import { useEcoMapStore, type MultiAlignMode } from '../../store/useEcoMapStore';
import { ACCENT_COLORS, RELATION_TYPE_META, UI_THEMES } from '../../utils/colors';
import { getEcoNodeDimensions } from '../../utils/autoLayout';
import { resolveBestEdgeSides } from '../../utils/edgeGeometry';
import { matchesEdgeSearch } from '../../utils/search';
import { getNodeLinkedGroupIds } from '../../utils/affiliations';
import { computeBoardRelationDiff } from '../../utils/boardDiff';
import {
  extractProjectFromPngBuffer,
  extractProjectFromSvgString,
} from '../../utils/imageEmbed';
import { parseImportedProjectJson } from '../../utils/exporters';
import { parseGedcomImport } from '../../utils/formats';
import type {
  AccentColor,
  AppEcoEdge,
  AppEcoNode,
  EntityProfile,
} from '../../types/ecomap';

const nodeTypes: NodeTypes = {
  characterCard: CharacterCardNode,
  groupFrame: GroupFrameNode,
};

const edgeTypes: EdgeTypes = {
  relation: RelationEdge,
};

interface EcoMapCanvasProps {
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
  showRight?: boolean;
  onOpenRight?: () => void;
}

/**
 * ラベル併記用の短いキャラクター名を生成する（例: "レン・アークライト" -> "レン"）
 */
function getShortDisplayName(
  node: AppEcoNode | undefined,
  entityMap: Map<string, EntityProfile>
): string {
  if (!node) return '';
  const ent = node.data.entityId ? entityMap.get(node.data.entityId) : undefined;
  const full = (ent?.name ?? node.data.title ?? '').trim();
  if (!full) return '';
  const firstToken = full.split(/[・\s　/／(（]/)[0] || full;
  return firstToken.length > 6 ? `${firstToken.slice(0, 5)}…` : firstToken;
}

export const EcoMapCanvas: React.FC<EcoMapCanvasProps> = ({
  canvasWrapperRef,
  showRight = true,
  onOpenRight,
}) => {
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  const project = useEcoMapStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const entityMap = useMemo(
    () => new Map(project.entities.map((e) => [e.id, e])),
    [project.entities]
  );

  const onNodesChange = useEcoMapStore((s) => s.onNodesChange);
  const onEdgesChange = useEcoMapStore((s) => s.onEdgesChange);
  const onConnect = useEcoMapStore((s) => s.onConnect);
  const onReconnect = useEcoMapStore((s) => s.onReconnect);
  const selectedNodeId = useEcoMapStore((s) => s.selectedNodeId);
  const selectedEdgeId = useEcoMapStore((s) => s.selectedEdgeId);
  const hoveredNodeId = useEcoMapStore((s) => s.hoveredNodeId);
  const hoveredEdgeId = useEcoMapStore((s) => s.hoveredEdgeId);
  const focusHighlightEnabled = useEcoMapStore((s) => s.focusHighlightEnabled);
  const focusHopDepth = useEcoMapStore((s) => s.focusHopDepth);
  const filterRelationType = useEcoMapStore((s) => s.filterRelationType);
  const filterMinStrength = useEcoMapStore((s) => s.filterMinStrength);
  const diffCompareBoardId = useEcoMapStore((s) => s.diffCompareBoardId);
  const setDiffCompareBoardId = useEcoMapStore((s) => s.setDiffCompareBoardId);
  const importProjectJson = useEcoMapStore((s) => s.importProjectJson);
  const importParsedQuickData = useEcoMapStore((s) => s.importParsedQuickData);
  const searchQuery = useEcoMapStore((s) => s.searchQuery);
  const isExporting = useEcoMapStore((s) => s.isExporting);
  const isCompactZoom = useEcoMapStore((s) => s.isCompactZoom);
  const setSelectedNodeId = useEcoMapStore((s) => s.setSelectedNodeId);
  const setSelectedEdgeId = useEcoMapStore((s) => s.setSelectedEdgeId);
  const setHoveredNodeId = useEcoMapStore((s) => s.setHoveredNodeId);
  const setViewportCenter = useEcoMapStore((s) => s.setViewportCenter);
  const setIsCompactZoom = useEcoMapStore((s) => s.setIsCompactZoom);

  const selectionMode = useEcoMapStore((s) => s.selectionMode);
  const setSelectionMode = useEcoMapStore((s) => s.setSelectionMode);
  const selectAllNodesOnActiveBoard = useEcoMapStore(
    (s) => s.selectAllNodesOnActiveBoard
  );
  const clearSelection = useEcoMapStore((s) => s.clearSelection);

  const connectMode = useEcoMapStore((s) => s.connectMode);
  const connectSourceNodeId = useEcoMapStore((s) => s.connectSourceNodeId);
  const setConnectMode = useEcoMapStore((s) => s.setConnectMode);
  const startConnectFromNode = useEcoMapStore((s) => s.startConnectFromNode);
  const handleConnectClickOnNode = useEcoMapStore(
    (s) => s.handleConnectClickOnNode
  );

  const pendingFocusNodeId = useEcoMapStore((s) => s.pendingFocusNodeId);
  const clearPendingFocus = useEcoMapStore((s) => s.clearPendingFocus);
  const pendingFocusEdgeId = useEcoMapStore((s) => s.pendingFocusEdgeId);
  const clearPendingFocusEdge = useEcoMapStore((s) => s.clearPendingFocusEdge);
  const pendingFitView = useEcoMapStore((s) => s.pendingFitView);
  const clearPendingFitView = useEcoMapStore((s) => s.clearPendingFitView);
  const addNodeWithNewEntity = useEcoMapStore((s) => s.addNodeWithNewEntity);
  const placeEntityOnActiveBoard = useEcoMapStore(
    (s) => s.placeEntityOnActiveBoard
  );
  const setFocusNode = useEcoMapStore((s) => s.setFocusNode);
  const toggleNodeMinimized = useEcoMapStore((s) => s.toggleNodeMinimized);
  const duplicateNode = useEcoMapStore((s) => s.duplicateNode);
  const deleteNode = useEcoMapStore((s) => s.deleteNode);
  const swapEdgeDirection = useEcoMapStore((s) => s.swapEdgeDirection);
  const deleteEdge = useEcoMapStore((s) => s.deleteEdge);
  const alignSelectedNodes = useEcoMapStore((s) => s.alignSelectedNodes);
  const groupSelectedNodes = useEcoMapStore((s) => s.groupSelectedNodes);
  const updateMultipleNodesColor = useEcoMapStore(
    (s) => s.updateMultipleNodesColor
  );
  const setMultipleNodesMinimized = useEcoMapStore(
    (s) => s.setMultipleNodesMinimized
  );
  const deleteMultipleNodes = useEcoMapStore((s) => s.deleteMultipleNodes);
  const pushSnapshot = useEcoMapStore((s) => s.pushSnapshot);
  const undo = useEcoMapStore((s) => s.undo);
  const redo = useEcoMapStore((s) => s.redo);

  const { setCenter, fitView, screenToFlowPosition } = useReactFlow();
  const prevBoardIdRef = useRef<string>(board.id);

  // 右クリックメニュー状態
  type ContextMenuState =
    | { kind: 'pane'; x: number; y: number; flowPos: { x: number; y: number } }
    | { kind: 'node'; x: number; y: number; nodeId: string; isGroup: boolean }
    | { kind: 'edge'; x: number; y: number; edgeId: string };
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  // 複数選択されているカードノード一覧
  const multiSelectedCardNodes = useMemo(
    () =>
      board.nodes.filter((n) => n.selected && n.data.kind !== 'group'),
    [board.nodes]
  );

  // 現在のビューポート中央のフロー座標をストアへ同期（新規追加を画面内の空き位置に置くため）
  const syncViewportCenter = useCallback(() => {
    const container = canvasWrapperRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const center = screenToFlowPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    setViewportCenter(center);
  }, [canvasWrapperRef, screenToFlowPosition, setViewportCenter]);

  useEffect(() => {
    const t = setTimeout(syncViewportCenter, 120);
    return () => clearTimeout(t);
  }, [board.id, syncViewportCenter]);

  // ドラッグ可能な全体図（MiniMap）の位置＆折りたたみ管理
  const MINIMAP_POS_KEY = 'bondweaver_minimap_pos_v1';
  const MINIMAP_COLLAPSED_KEY = 'bondweaver_minimap_collapsed_v1';
  const CONTROLS_COLLAPSED_KEY = 'bondweaver_controls_collapsed_v1';
  const minimapShellRef = useRef<HTMLDivElement | null>(null);
  const [minimapCollapsed, setMinimapCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MINIMAP_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CONTROLS_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleMinimapCollapsed = useCallback(() => {
    setMinimapCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MINIMAP_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const toggleControlsCollapsed = useCallback(() => {
    setControlsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(CONTROLS_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const [minimapPos, setMinimapPos] = useState<{ x: number; y: number } | null>(
    () => {
      try {
        const raw = localStorage.getItem(MINIMAP_POS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { x: number; y: number };
          if (
            typeof parsed?.x === 'number' &&
            typeof parsed?.y === 'number' &&
            Number.isFinite(parsed.x) &&
            Number.isFinite(parsed.y)
          ) {
            return parsed;
          }
        }
      } catch {
        // ignore
      }
      return null;
    }
  );
  const [isDraggingMinimap, setIsDraggingMinimap] = useState(false);

  const clampMinimapPos = useCallback(
    (x: number, y: number): { x: number; y: number } => {
      const container = canvasWrapperRef.current;
      const shell = minimapShellRef.current;
      if (!container || !shell) return { x, y };
      const cRect = container.getBoundingClientRect();
      const sRect = shell.getBoundingClientRect();
      const margin = 8;
      const maxX = Math.max(margin, cRect.width - sRect.width - margin);
      const maxY = Math.max(margin, cRect.height - sRect.height - margin);
      return {
        x: Math.round(Math.min(Math.max(margin, x), maxX)),
        y: Math.round(Math.min(Math.max(margin, y), maxY)),
      };
    },
    [canvasWrapperRef]
  );

  const persistMinimapPos = useCallback((pos: { x: number; y: number } | null) => {
    try {
      if (pos) localStorage.setItem(MINIMAP_POS_KEY, JSON.stringify(pos));
      else localStorage.removeItem(MINIMAP_POS_KEY);
    } catch {
      // ignore
    }
  }, []);

  const handleMinimapPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();

      const container = canvasWrapperRef.current;
      const shell = minimapShellRef.current;
      if (!container || !shell) return;

      const cRect = container.getBoundingClientRect();
      const sRect = shell.getBoundingClientRect();
      const startLeft = sRect.left - cRect.left;
      const startTop = sRect.top - cRect.top;
      const startClientX = e.clientX;
      const startClientY = e.clientY;

      setIsDraggingMinimap(true);
      let latestPos = { x: Math.round(startLeft), y: Math.round(startTop) };

      const handleMove = (moveEvent: PointerEvent) => {
        const nextX = startLeft + (moveEvent.clientX - startClientX);
        const nextY = startTop + (moveEvent.clientY - startClientY);
        latestPos = clampMinimapPos(nextX, nextY);
        setMinimapPos(latestPos);
      };

      const handleUp = () => {
        setIsDraggingMinimap(false);
        persistMinimapPos(latestPos);
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    },
    [canvasWrapperRef, clampMinimapPos, persistMinimapPos]
  );

  const resetMinimapPos = useCallback(() => {
    setMinimapPos(null);
    persistMinimapPos(null);
  }, [persistMinimapPos]);

  // キャンバスサイズ変更時（ウィンドウリサイズ・左右パネル開閉時）および開閉切替時に全体図が画面外へはみ出さないよう補正
  useEffect(() => {
    const container = canvasWrapperRef.current;
    if (!container) return;
    const clampCurrent = () => {
      setMinimapPos((prev) => {
        if (!prev) return prev;
        const clamped = clampMinimapPos(prev.x, prev.y);
        if (clamped.x === prev.x && clamped.y === prev.y) return prev;
        persistMinimapPos(clamped);
        return clamped;
      });
    };
    clampCurrent();
    const observer = new ResizeObserver(clampCurrent);
    observer.observe(container);
    return () => observer.disconnect();
  }, [canvasWrapperRef, clampMinimapPos, persistMinimapPos, minimapCollapsed]);

  const sourceNodeName = useMemo(() => {
    if (!connectSourceNodeId) return null;
    const node = board.nodes.find((n) => n.id === connectSourceNodeId);
    if (!node) return null;
    const ent = node.data.entityId ? entityMap.get(node.data.entityId) : undefined;
    return ent?.name ?? node.data.title ?? '（無題）';
  }, [board.nodes, connectSourceNodeId, entityMap]);

  // ボード切替・フォーカス指定・エッジ両端フォーカス・整列後のビュー調整
  useEffect(() => {
    const timer = setTimeout(() => {
      if (pendingFitView) {
        fitView({ padding: 0.16, duration: 360 });
        clearPendingFitView();
        prevBoardIdRef.current = board.id;
        return;
      }

      if (pendingFocusEdgeId) {
        const edge = board.edges.find((e) => e.id === pendingFocusEdgeId);
        if (edge) {
          fitView({
            nodes: [{ id: edge.source }, { id: edge.target }],
            padding: 0.35,
            duration: 420,
            maxZoom: 1.15,
          });
        }
        clearPendingFocusEdge();
        prevBoardIdRef.current = board.id;
        return;
      }

      if (pendingFocusNodeId) {
        const target = board.nodes.find((n) => n.id === pendingFocusNodeId);
        if (target) {
          setCenter(target.position.x + 135, target.position.y + 80, {
            zoom: 1.0,
            duration: 420,
          });
        }
        clearPendingFocus();
        prevBoardIdRef.current = board.id;
        return;
      }

      if (prevBoardIdRef.current !== board.id) {
        fitView({ padding: 0.18, duration: 320 });
        prevBoardIdRef.current = board.id;
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [
    board.id,
    pendingFocusNodeId,
    pendingFocusEdgeId,
    pendingFitView,
    board.nodes,
    board.edges,
    setCenter,
    fitView,
    clearPendingFocus,
    clearPendingFocusEdge,
    clearPendingFitView,
  ]);

  // Ctrl+Z / Ctrl+Y / Ctrl+A / Escape ショートカット（モーダル表示中は背後の操作を止める）
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
        if (connectMode) {
          setConnectMode(false);
          return;
        }
        if (multiSelectedCardNodes.length > 0) {
          clearSelection();
          return;
        }
        if (selectionMode) {
          setSelectionMode(false);
          return;
        }
      }
      if (document.querySelector('[data-modal-open="true"]')) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        selectAllNodesOnActiveBoard();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    undo,
    redo,
    connectMode,
    setConnectMode,
    selectionMode,
    setSelectionMode,
    multiSelectedCardNodes.length,
    clearSelection,
    selectAllNodesOnActiveBoard,
    contextMenu,
  ]);

  // アクティブな関係フォーカス基準ノード（ホバー優先、なければ選択中カードノード）
  const activeFocusNodeId = useMemo(() => {
    if (!focusHighlightEnabled || connectMode) return null;
    const candidateId = hoveredNodeId ?? selectedNodeId;
    if (!candidateId) return null;
    const node = board.nodes.find((n) => n.id === candidateId);
    if (!node || node.data.kind === 'group') return null;
    return candidateId;
  }, [focusHighlightEnabled, connectMode, hoveredNodeId, selectedNodeId, board.nodes]);

  // 折りたたまれているグループ枠とそのメンバーの対応表
  const { collapsedGroupIds, nodeToCollapsedGroup } = useMemo(() => {
    const collapsed = new Set<string>();
    for (const n of board.nodes) {
      if (n.data.kind === 'group' && n.data.groupCollapsed) {
        collapsed.add(n.id);
      }
    }
    const map = new Map<string, string>();
    if (collapsed.size > 0) {
      for (const n of board.nodes) {
        if (n.data.kind !== 'group') {
          const gid = getNodeLinkedGroupIds(n.data).find((id) => collapsed.has(id));
          if (gid) map.set(n.id, gid);
        }
      }
    }
    return { collapsedGroupIds: collapsed, nodeToCollapsedGroup: map };
  }, [board.nodes]);

  // ボード間差分比較（有効時）
  const diffBaseBoard = useMemo(
    () =>
      diffCompareBoardId && diffCompareBoardId !== board.id
        ? project.boards.find((b) => b.id === diffCompareBoardId) ?? null
        : null,
    [diffCompareBoardId, board.id, project.boards]
  );

  const boardDiff = useMemo(() => {
    if (!diffBaseBoard) return null;
    return computeBoardRelationDiff(diffBaseBoard, board, entityMap);
  }, [diffBaseBoard, board, entityMap]);

  // ノードの描画レイヤー（zIndex）を統一管理：
  // グループ枠(-10) < 関係線(5〜12) < 通常ラベル(8〜14) < 人物・組織カード(20〜25) < 選択・ホバー中エッジラベル(35)
  // 折りたたみグループ枠に属するカードノードは非表示にし、折りたたみグループ本体は前面(22)へ
  const styledNodes: AppEcoNode[] = useMemo(() => {
    return board.nodes
      .filter((node) => !nodeToCollapsedGroup.has(node.id))
      .map((node) => {
        if (node.data.kind === 'group') {
          const isCollapsed = collapsedGroupIds.has(node.id);
          return {
            ...node,
            zIndex: isCollapsed ? 22 : -10,
            dragHandle: '.group-frame-header',
            selectable: isCollapsed,
            selected: node.id === selectedNodeId,
            style: isCollapsed
              ? { ...node.style, width: 250, height: 'auto', pointerEvents: 'auto' as const }
              : { ...node.style, pointerEvents: 'none' as const },
          };
        }
        const isSelected = node.selected || node.id === selectedNodeId;
        const isHovered = node.id === hoveredNodeId;
        const zIndex = isSelected ? 26 : isHovered ? 24 : node.data.isFocus ? 22 : 20;
        return { ...node, zIndex };
      });
  }, [board.nodes, selectedNodeId, hoveredNodeId, collapsedGroupIds, nodeToCollapsedGroup]);

  // エッジのハンドル方向・辺に沿った接続点の自動分散・起点名・Nホップフォーカス・関係フィルタ・集約・差分を計算
  const styledEdges: AppEcoEdge[] = useMemo(() => {
    const visibleNodeMap = new Map(styledNodes.map((n) => [n.id, n]));
    const rectMap = new Map<
      string,
      { x: number; y: number; w: number; h: number; cx: number; cy: number }
    >();
    for (const n of styledNodes) {
      const dim =
        n.data.kind === 'group' && n.data.groupCollapsed
          ? { width: 250, height: 86 }
          : getEcoNodeDimensions(n, entityMap);
      rectMap.set(n.id, {
        x: n.position.x,
        y: n.position.y,
        w: dim.width,
        h: dim.height,
        cx: n.position.x + dim.width / 2,
        cy: n.position.y + dim.height / 2,
      });
    }

    // 0. 関係フィルタ＋差分ゴースト＋折りたたみグループ集約を適用した有効エッジ一覧を生成
    const rawEdges: { edge: AppEcoEdge; aggregatedCount?: number }[] = [];
    const baseEdgeList = boardDiff
      ? [...board.edges, ...boardDiff.removedGhostEdges]
      : board.edges;

    const aggregatedBuckets = new Map<
      string,
      { src: string; tgt: string; edges: AppEcoEdge[] }
    >();

    for (const edge of baseEdgeList) {
      const d = edge.data;
      const isDiffRemoved = boardDiff?.removedGhostEdges.some((g) => g.id === edge.id);
      // 関係種別・最小強度フィルタ（差分消滅エッジ以外）
      if (!isDiffRemoved) {
        if (filterRelationType && (d?.relationType ?? 'neutral') !== filterRelationType) {
          continue;
        }
        if (filterMinStrength > 1 && (d?.strength ?? 3) < filterMinStrength) {
          continue;
        }
      }

      const mappedSrc = nodeToCollapsedGroup.get(edge.source) ?? edge.source;
      const mappedTgt = nodeToCollapsedGroup.get(edge.target) ?? edge.target;
      if (mappedSrc === mappedTgt) continue; // 同じ折りたたみグループ内の関係は隠す

      if (mappedSrc !== edge.source || mappedTgt !== edge.target) {
        const key =
          mappedSrc < mappedTgt
            ? `${mappedSrc}::${mappedTgt}`
            : `${mappedTgt}::${mappedSrc}`;
        if (!aggregatedBuckets.has(key)) {
          aggregatedBuckets.set(key, { src: mappedSrc, tgt: mappedTgt, edges: [] });
        }
        aggregatedBuckets.get(key)!.edges.push(edge);
      } else {
        rawEdges.push({ edge });
      }
    }

    for (const [key, bucket] of aggregatedBuckets) {
      const sample = bucket.edges[0];
      const maxStrength = Math.max(
        ...bucket.edges.map((e) => e.data?.strength ?? 3)
      ) as 1 | 2 | 3 | 4 | 5;
      rawEdges.push({
        aggregatedCount: bucket.edges.length,
        edge: {
          ...sample,
          id: `agg_${key}`,
          source: bucket.src,
          target: bucket.tgt,
          selectable: false,
          data: {
            relationType: sample.data?.relationType ?? 'trust',
            direction: 'bidirectional',
            label:
              bucket.edges.length === 1
                ? sample.data?.label ?? ''
                : `${bucket.edges.length}件の関係`,
            strength: maxStrength,
            color: sample.data?.color ?? 'indigo',
          },
        },
      });
    }

    // Nホップ（1次 / 2次）フォーカス対象エッジの事前計算
    const focusConnectedEdgeIds = new Set<string>();
    if (activeFocusNodeId !== null && !isExporting) {
      const hop1Nodes = new Set<string>([activeFocusNodeId]);
      for (const { edge } of rawEdges) {
        if (edge.source === activeFocusNodeId || edge.target === activeFocusNodeId) {
          focusConnectedEdgeIds.add(edge.id);
          hop1Nodes.add(edge.source);
          hop1Nodes.add(edge.target);
        }
      }
      if (focusHopDepth >= 2) {
        for (const { edge } of rawEdges) {
          if (hop1Nodes.has(edge.source) || hop1Nodes.has(edge.target)) {
            focusConnectedEdgeIds.add(edge.id);
          }
        }
      }
    }

    // 1. まず各エッジの接続辺（top/right/bottom/left）を共通ロジックで常に動的に決定
    const resolved = rawEdges.map(({ edge, aggregatedCount }) => {
      const srcR = rectMap.get(edge.source);
      const tgtR = rectMap.get(edge.target);

      let sourceHandle: string = 'right';
      let targetHandle: string = 'left';

      if (srcR && tgtR) {
        const sides = resolveBestEdgeSides(srcR, tgtR);
        sourceHandle = sides.sourceHandle;
        targetHandle = sides.targetHandle;
      }

      return {
        edge,
        aggregatedCount,
        sourceHandle,
        targetHandle,
      };
    });

    // 2. 同じノードの同じ辺に集まる全エッジを収集し、相手ノードの位置順に等間隔分散
    interface EndpointSlot {
      edgeId: string;
      end: 'source' | 'target';
      otherCoord: number;
    }
    const sideBuckets = new Map<string, EndpointSlot[]>();
    const addToBucket = (
      nodeId: string,
      side: string,
      edgeId: string,
      end: 'source' | 'target',
      otherNodeId: string
    ) => {
      const key = `${nodeId}::${side}`;
      if (!sideBuckets.has(key)) sideBuckets.set(key, []);
      const otherC = rectMap.get(otherNodeId);
      const otherCoord =
        side === 'top' || side === 'bottom'
          ? otherC?.cx ?? 0
          : otherC?.cy ?? 0;
      sideBuckets.get(key)!.push({ edgeId, end, otherCoord });
    };

    for (const item of resolved) {
      addToBucket(
        item.edge.source,
        item.sourceHandle,
        item.edge.id,
        'source',
        item.edge.target
      );
      addToBucket(
        item.edge.target,
        item.targetHandle,
        item.edge.id,
        'target',
        item.edge.source
      );
    }

    const offsetMap = new Map<string, number>();
    for (const [key, slots] of sideBuckets) {
      if (slots.length <= 1) continue;
      const [nodeId, side] = key.split('::');
      const dim = rectMap.get(nodeId);
      const sideSpan =
        side === 'top' || side === 'bottom'
          ? (dim?.w ?? 276) * 0.62
          : (dim?.h ?? 160) * 0.6;

      slots.sort(
        (a, b) => a.otherCoord - b.otherCoord || a.edgeId.localeCompare(b.edgeId)
      );
      const count = slots.length;
      const step = Math.min(44, sideSpan / Math.max(1, count - 1));
      const totalSpan = step * (count - 1);

      slots.forEach((slot, idx) => {
        const offset = Math.round(-totalSpan / 2 + idx * step);
        offsetMap.set(`${slot.edgeId}::${slot.end}`, offset);
      });
    }

    // 3. 最終エッジ配列を構築
    return resolved.map(({ edge, aggregatedCount, sourceHandle, targetHandle }) => {
      const d = edge.data;
      const relMeta =
        RELATION_TYPE_META[d?.relationType ?? 'neutral'] ??
        RELATION_TYPE_META.neutral;
      const colorKey = d?.color ?? relMeta.defaultColor;
      const isSelectedEdge =
        !isExporting && (Boolean(edge.selected) || edge.id === selectedEdgeId);
      const searchMatched =
        !isExporting &&
        searchQuery.trim() !== '' &&
        matchesEdgeSearch(edge, searchQuery);

      const diffStatus: EdgeRenderMeta['diffStatus'] = boardDiff
        ? edge.id.startsWith('diff_removed_')
          ? 'removed'
          : boardDiff.edgeStatusMap.get(edge.id) ?? 'unchanged'
        : undefined;

      const diffHex =
        diffStatus === 'added'
          ? '#10b981'
          : diffStatus === 'changed'
          ? '#f59e0b'
          : diffStatus === 'removed'
          ? '#f43f5e'
          : null;

      const strokeHex = isSelectedEdge
        ? palette.selectedEdgeHex
        : diffHex
        ? diffHex
        : searchMatched
        ? '#f59e0b'
        : ACCENT_COLORS[colorKey]?.hex ?? palette.defaultEdgeHex;

      let focusState: EdgeRenderMeta['focusState'] = 'normal';
      if (!isExporting) {
        if (hoveredEdgeId) {
          focusState = edge.id === hoveredEdgeId ? 'highlighted' : 'dimmed';
        } else if (activeFocusNodeId !== null) {
          focusState = focusConnectedEdgeIds.has(edge.id)
            ? 'highlighted'
            : 'dimmed';
        } else if (boardDiff && diffStatus === 'unchanged') {
          focusState = 'dimmed';
        }
      }

      const strength = d?.strength ?? relMeta.defaultStrength;
      const baseWidth =
        aggregatedCount && aggregatedCount > 1
          ? Math.min(6, 2.2 + aggregatedCount * 0.65)
          : 1.4 + strength * 0.55;
      const strokeWidth =
        isSelectedEdge ||
        searchMatched ||
        focusState === 'highlighted' ||
        (diffStatus && diffStatus !== 'unchanged')
          ? Math.max(3.2, baseWidth + 1.0)
          : baseWidth;

      const dir = d?.direction ?? 'bidirectional';
      const showEndArrow =
        dir === 'unidirectional' || dir === 'bidirectional' || dir === 'asymmetric';
      const showStartArrow = dir === 'bidirectional' || dir === 'asymmetric';

      const renderMeta: EdgeRenderMeta = {
        sourceOffset: offsetMap.get(`${edge.id}::source`) ?? 0,
        targetOffset: offsetMap.get(`${edge.id}::target`) ?? 0,
        sourceShortName: getShortDisplayName(visibleNodeMap.get(edge.source), entityMap),
        targetShortName: getShortDisplayName(visibleNodeMap.get(edge.target), entityMap),
        focusState,
        searchMatched,
        diffStatus,
        aggregatedCount,
      };

      return {
        ...edge,
        selected: isSelectedEdge,
        type: 'relation',
        sourceHandle,
        targetHandle,
        reconnectable: !aggregatedCount && diffStatus !== 'removed',
        zIndex:
          focusState === 'highlighted' ||
          isSelectedEdge ||
          searchMatched ||
          (diffStatus && diffStatus !== 'unchanged')
            ? 12
            : 5,
        animated: Boolean(d?.animated) || diffStatus === 'added',
        data: {
          ...(d ?? {
            relationType: 'neutral',
            direction: 'bidirectional',
            label: '',
            strength: 2,
          }),
          __renderMeta: renderMeta,
        },
        markerStart: showStartArrow
          ? {
              type: MarkerType.ArrowClosed,
              color: strokeHex,
              width: 15,
              height: 15,
            }
          : undefined,
        markerEnd: showEndArrow
          ? {
              type: MarkerType.ArrowClosed,
              color: strokeHex,
              width: 15,
              height: 15,
            }
          : undefined,
        style: {
          ...edge.style,
          stroke: strokeHex,
          strokeWidth,
          strokeDasharray:
            diffStatus === 'removed'
              ? '5 5'
              : d?.dashed && !d?.zigzag
              ? '6 5'
              : undefined,
        },
      };
    });
  }, [
    board.edges,
    styledNodes,
    entityMap,
    palette,
    activeFocusNodeId,
    focusHopDepth,
    filterRelationType,
    filterMinStrength,
    nodeToCollapsedGroup,
    boardDiff,
    selectedEdgeId,
    hoveredEdgeId,
    searchQuery,
    isExporting,
  ]);

  const computeMenuCoords = useCallback(
    (clientX: number, clientY: number) => {
      const container = canvasWrapperRef.current;
      if (!container) return { x: 16, y: 16 };
      const rect = container.getBoundingClientRect();
      const menuW = 200;
      const menuH = 260;
      const rawX = clientX - rect.left;
      const rawY = clientY - rect.top;
      return {
        x: Math.max(8, Math.min(rawX, Math.max(8, rect.width - menuW - 8))),
        y: Math.max(8, Math.min(rawY, Math.max(8, rect.height - menuH - 8))),
      };
    },
    [canvasWrapperRef]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (
      e.dataTransfer.types.includes('application/bondweaver-entity-id') ||
      e.dataTransfer.types.includes('Files')
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      const entityId = e.dataTransfer.getData('application/bondweaver-entity-id');
      if (entityId) {
        e.preventDefault();
        const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
        placeEntityOnActiveBoard(entityId, {
          x: Math.round(pos.x - 135),
          y: Math.round(pos.y - 70),
        });
        return;
      }

      // PNG / SVG（プロジェクト埋め込み画像）・JSON・GEDCOM の直接ドロップ読み込み
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      e.preventDefault();
      const lower = file.name.toLowerCase();
      try {
        if (lower.endsWith('.png')) {
          const buf = await file.arrayBuffer();
          const proj = extractProjectFromPngBuffer(buf);
          if (proj) {
            importProjectJson(proj);
          } else {
            alert('このPNG画像にはBondWeaverの編集データが埋め込まれていません。');
          }
        } else if (lower.endsWith('.svg')) {
          const text = await file.text();
          const proj = extractProjectFromSvgString(text);
          if (proj) {
            importProjectJson(proj);
          } else {
            alert('このSVG画像にはBondWeaverの編集データが埋め込まれていません。');
          }
        } else if (lower.endsWith('.json')) {
          const text = await file.text();
          const proj = parseImportedProjectJson(text);
          if (proj) importProjectJson(proj);
        } else if (lower.endsWith('.ged')) {
          const text = await file.text();
          const parsed = parseGedcomImport(text);
          if (parsed.nodes.length > 0) {
            importParsedQuickData(parsed, { autoLayout: 'genogram' });
          }
        }
      } catch {
        // ignore
      }
    },
    [
      screenToFlowPosition,
      placeEntityOnActiveBoard,
      importProjectJson,
      importParsedQuickData,
    ]
  );

  const multiIds = useMemo(
    () => multiSelectedCardNodes.map((n) => n.id),
    [multiSelectedCardNodes]
  );
  const allMultiMinimized =
    multiSelectedCardNodes.length > 0 &&
    multiSelectedCardNodes.every((n) => Boolean(n.data.minimized));

  return (
    <div
      ref={canvasWrapperRef}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      style={{ backgroundColor: palette.canvasBgHex }}
      className="relative h-full w-full flex-1 transition-colors duration-200"
    >
      {/* 折りたたみ可能な凡例（使用中の関係種別・記号のみ表示） */}
      {!isExporting && <MapLegend edges={board.edges} />}

      {/* ボード間関係性差分（Diff）比較バナー */}
      {!isExporting && boardDiff && diffBaseBoard && (
        <div
          className={`pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] shadow-xl ${
            palette.isLight
              ? 'border-indigo-300 bg-white/95 text-slate-800'
              : 'border-indigo-500/40 bg-slate-900/95 text-slate-100'
          }`}
        >
          <span className="font-bold text-indigo-500">
            差分比較: 「{diffBaseBoard.name}」→「{board.name}」
          </span>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-500">
            +新規 {boardDiff.counts.added}
          </span>
          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-bold text-amber-500">
            変化 {boardDiff.counts.changed}
          </span>
          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-bold text-rose-500">
            消滅 {boardDiff.counts.removed}
          </span>
          <button
            type="button"
            onClick={() => setDiffCompareBoardId(null)}
            className="ml-1 inline-flex items-center gap-0.5 rounded-md bg-slate-500/20 px-2 py-0.5 font-semibold hover:bg-slate-500/35 transition"
          >
            <X className="h-3 w-3" />
            比較終了
          </button>
        </div>
      )}

      {/* 複数選択時のフローティング整列・一括操作バー */}
      {!isExporting && multiSelectedCardNodes.length >= 2 && !connectMode && (
        <div
          className={`pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex flex-wrap items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] shadow-2xl ${
            palette.isLight
              ? 'border-slate-300 bg-white/95 text-slate-800'
              : 'border-slate-700 bg-slate-900/95 text-slate-100'
          }`}
        >
          <span className="px-1.5 font-bold text-indigo-500">
            {multiSelectedCardNodes.length}件選択中
          </span>
          <div className="h-4 w-px bg-slate-500/30" />
          {(
            [
              { mode: 'left' as MultiAlignMode, title: '左揃え', icon: AlignStartVertical },
              { mode: 'centerX' as MultiAlignMode, title: '左右中央揃え', icon: AlignCenterVertical },
              { mode: 'right' as MultiAlignMode, title: '右揃え', icon: AlignEndVertical },
              { mode: 'top' as MultiAlignMode, title: '上揃え', icon: AlignStartHorizontal },
              { mode: 'centerY' as MultiAlignMode, title: '上下中央揃え', icon: AlignCenterHorizontal },
              { mode: 'bottom' as MultiAlignMode, title: '下揃え', icon: AlignEndHorizontal },
              { mode: 'distributeH' as MultiAlignMode, title: '横に等間隔配置', icon: AlignHorizontalSpaceAround },
              { mode: 'distributeV' as MultiAlignMode, title: '縦に等間隔配置', icon: AlignVerticalSpaceAround },
            ] as const
          ).map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.mode}
                type="button"
                title={btn.title}
                onClick={() => alignSelectedNodes(multiIds, btn.mode)}
                className={`rounded p-1 transition ${
                  palette.isLight
                    ? 'hover:bg-indigo-100 hover:text-indigo-700'
                    : 'hover:bg-slate-800 hover:text-indigo-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}
          <div className="h-4 w-px bg-slate-500/30" />
          <button
            type="button"
            title="選択ノードを新しいグループ枠で囲む"
            onClick={() => groupSelectedNodes(multiIds)}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-1 font-semibold transition ${
              palette.isLight
                ? 'hover:bg-sky-100 text-sky-700'
                : 'hover:bg-sky-500/20 text-sky-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>枠で囲む</span>
          </button>
          <button
            type="button"
            title={allMultiMinimized ? '選択ノードを展開' : '選択ノードを最小化'}
            onClick={() => setMultipleNodesMinimized(multiIds, !allMultiMinimized)}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-1 font-medium transition ${
              palette.isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
            }`}
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>{allMultiMinimized ? '展開' : '最小化'}</span>
          </button>
          <div className="flex items-center gap-1 px-1">
            {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
              <button
                key={c}
                type="button"
                title={`選択ノードの色を${ACCENT_COLORS[c].label}に変更`}
                onClick={() => updateMultipleNodesColor(multiIds, c)}
                style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                className="h-3.5 w-3.5 rounded-full opacity-80 hover:opacity-100 hover:scale-115 transition"
              />
            ))}
          </div>
          <div className="h-4 w-px bg-slate-500/30" />
          {!showRight && onOpenRight && (
            <button
              type="button"
              title="右パネルを開いて選択中ノード・関係線の詳細を一括設定"
              onClick={onOpenRight}
              className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-1 font-semibold text-white hover:bg-indigo-500 transition"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>一括設定</span>
            </button>
          )}
          <button
            type="button"
            title="選択ノードをこのマップから削除"
            onClick={() => deleteMultipleNodes(multiIds)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-1 font-semibold text-rose-500 hover:bg-rose-500/15 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>削除</span>
          </button>
          <button
            type="button"
            title="選択を解除 (Esc)"
            onClick={clearSelection}
            className={`rounded p-1 transition ${
              palette.isLight
                ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 範囲選択モードバナー（複数選択バーが表示されていないとき） */}
      {!isExporting &&
        selectionMode &&
        !connectMode &&
        multiSelectedCardNodes.length < 2 && (
          <div className="pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex items-center gap-2.5 rounded-full border border-indigo-400/60 bg-indigo-950/95 px-4 py-1.5 text-xs text-indigo-100 shadow-xl">
            <BoxSelect className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
            <span>
              <strong>範囲選択モード</strong>：左ドラッグで囲んで複数選択（中/右ドラッグで画面移動・右パネルで一括設定）
            </span>
            <button
              type="button"
              onClick={selectAllNodesOnActiveBoard}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-700/80 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-600 transition"
            >
              <CheckSquare className="h-3 w-3" />
              全選択
            </button>
            <button
              type="button"
              onClick={() => setSelectionMode(false)}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-800/80 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-700 transition"
            >
              <X className="h-3 w-3" />
              終了 (Esc)
            </button>
          </div>
        )}

      {/* 右クリックコンテキストメニュー */}
      {contextMenu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setContextMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu(null);
            }}
          />
          <div
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className={`absolute z-50 w-48 rounded-xl border p-1.5 text-xs shadow-2xl space-y-0.5 ${
              palette.isLight
                ? 'border-slate-200 bg-white text-slate-800'
                : 'border-slate-700 bg-slate-900 text-slate-100'
            }`}
          >
            {contextMenu.kind === 'pane' && (
              <>
                <div className="px-2 py-1 text-[10px] font-bold text-slate-400">
                  この位置に追加
                </div>
                {(
                  [
                    { kind: 'character' as const, label: '人物を追加', icon: User },
                    { kind: 'organization' as const, label: '組織を追加', icon: Building2 },
                    { kind: 'place' as const, label: '場所を追加', icon: MapPin },
                    { kind: 'concept' as const, label: '出来事を追加', icon: Sparkles },
                    { kind: 'note' as const, label: 'メモを追加', icon: StickyNote },
                    { kind: 'group' as const, label: 'グループ枠を追加', icon: Layers },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => {
                        addNodeWithNewEntity(item.kind, {
                          x: Math.round(contextMenu.flowPos.x - 135),
                          y: Math.round(contextMenu.flowPos.y - 70),
                        });
                        setContextMenu(null);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                        palette.isLight
                          ? 'hover:bg-slate-100'
                          : 'hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 text-indigo-500" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <div className="my-1 border-t border-slate-500/20" />
                <button
                  type="button"
                  onClick={() => {
                    fitView({ padding: 0.16, duration: 360 });
                    setContextMenu(null);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                    palette.isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                  }`}
                >
                  <Maximize className="h-3.5 w-3.5 text-emerald-500" />
                  <span>マップ全体を表示</span>
                </button>
              </>
            )}

            {contextMenu.kind === 'node' && (
              <>
                {!contextMenu.isGroup && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        startConnectFromNode(contextMenu.nodeId);
                        setContextMenu(null);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                        palette.isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                      }`}
                    >
                      <Link2 className="h-3.5 w-3.5 text-emerald-500" />
                      <span>関係を結ぶ / 切り離す</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusNode(contextMenu.nodeId, true);
                        setContextMenu(null);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                        palette.isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                      }`}
                    >
                      <Star className="h-3.5 w-3.5 text-amber-500" />
                      <span>中心人物にして放射整列</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleNodeMinimized(contextMenu.nodeId);
                        setContextMenu(null);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                        palette.isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                      }`}
                    >
                      <Minimize2 className="h-3.5 w-3.5 text-sky-500" />
                      <span>最小表示を切り替え</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    duplicateNode(contextMenu.nodeId);
                    setContextMenu(null);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                    palette.isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                  }`}
                >
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                  <span>複製する</span>
                </button>
                <div className="my-1 border-t border-slate-500/20" />
                <button
                  type="button"
                  onClick={() => {
                    deleteNode(contextMenu.nodeId);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-500 hover:bg-rose-500/15 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>このマップから削除</span>
                </button>
              </>
            )}

            {contextMenu.kind === 'edge' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    swapEdgeDirection(contextMenu.edgeId);
                    setContextMenu(null);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                    palette.isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                  }`}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 text-indigo-500" />
                  <span>起点と相手を反転</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteEdge(contextMenu.edgeId);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-500 hover:bg-rose-500/15 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>この関係線を削除</span>
                </button>
              </>
            )}
          </div>
        </>
      )}
      {/* クリック接続モードバナー */}
      {connectMode && (
        <div className="pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex items-center gap-3 rounded-full border border-emerald-400/60 bg-emerald-950/95 px-4 py-1.5 text-xs text-emerald-100 shadow-xl">
          <Link2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>
            {sourceNodeName ? (
              <>
                起点: <strong>「{sourceNodeName}」</strong> → 相手をクリックで
                <strong>関係を結ぶ</strong>（接続済みなら<strong>切り離し</strong>）
              </>
            ) : (
              <>関係を結びたい起点の人物・要素をクリックしてください</>
            )}
          </span>
          <button
            type="button"
            onClick={() => setConnectMode(false)}
            className="inline-flex items-center gap-1 rounded-full bg-emerald-800/80 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700 transition"
          >
            <X className="h-3 w-3" />
            終了 (Esc)
          </button>
        </div>
      )}

      <ReactFlow
        nodes={styledNodes}
        edges={styledEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onReconnect={onReconnect}
        edgesReconnectable
        onNodeDragStart={() => pushSnapshot()}
        onBeforeDelete={async () => {
          pushSnapshot();
          return true;
        }}
        onNodeMouseEnter={(_e, node) => {
          if (node.data.kind !== 'group') {
            setHoveredNodeId(node.id);
          }
        }}
        onNodeMouseLeave={(_e, node) => {
          if (hoveredNodeId === node.id) {
            setHoveredNodeId(null);
          }
        }}
        onNodeClick={(e, node) => {
          setContextMenu(null);
          if (node.data.kind === 'group') {
            const targetEl = e.target as HTMLElement | null;
            if (!targetEl?.closest('.group-frame-header')) {
              return;
            }
            setSelectedNodeId(node.id);
            return;
          }
          if (connectMode) {
            handleConnectClickOnNode(node.id);
            return;
          }
          if (e.shiftKey || e.ctrlKey || e.metaKey) {
            return;
          }
          setSelectedNodeId(node.id);
        }}
        onEdgeClick={(e, edge) => {
          setContextMenu(null);
          if (e.shiftKey || e.ctrlKey || e.metaKey) {
            return;
          }
          setSelectedEdgeId(edge.id);
        }}
        onSelectionChange={({ nodes: selNodes, edges: selEdges }) => {
          const cardNodes = selNodes.filter((n) => n.data?.kind !== 'group');
          if (cardNodes.length >= 2 || selEdges.length >= 2) {
            if (selectedNodeId !== null) setSelectedNodeId(null);
            if (selectedEdgeId !== null) setSelectedEdgeId(null);
          } else if (cardNodes.length === 1 && selEdges.length === 0) {
            if (selectedNodeId !== cardNodes[0].id) {
              setSelectedNodeId(cardNodes[0].id);
            }
          } else if (selEdges.length === 1 && cardNodes.length === 0) {
            if (selectedEdgeId !== selEdges[0].id) {
              setSelectedEdgeId(selEdges[0].id);
            }
          }
        }}
        selectionOnDrag={selectionMode && !connectMode}
        panOnDrag={selectionMode && !connectMode ? [1, 2] : true}
        selectionMode={SelectionMode.Partial}
        multiSelectionKeyCode={['Shift', 'Control', 'Meta']}
        onPaneClick={() => {
          setContextMenu(null);
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setHoveredNodeId(null);
        }}
        onMove={(_e, vp) => {
          const compact = vp.zoom < 0.55;
          if (compact !== isCompactZoom) {
            setIsCompactZoom(compact);
          }
        }}
        onMoveEnd={(_e, vp) => {
          const compact = vp.zoom < 0.55;
          if (compact !== isCompactZoom) {
            setIsCompactZoom(compact);
          }
          syncViewportCenter();
        }}
        onPaneContextMenu={(e) => {
          e.preventDefault();
          const coords = computeMenuCoords(e.clientX, e.clientY);
          const flowPos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
          setContextMenu({ kind: 'pane', ...coords, flowPos });
        }}
        onNodeContextMenu={(e, node) => {
          e.preventDefault();
          setSelectedNodeId(node.id);
          const coords = computeMenuCoords(e.clientX, e.clientY);
          setContextMenu({
            kind: 'node',
            ...coords,
            nodeId: node.id,
            isGroup: node.data.kind === 'group',
          });
        }}
        onEdgeContextMenu={(e, edge) => {
          e.preventDefault();
          setSelectedEdgeId(edge.id);
          const coords = computeMenuCoords(e.clientX, e.clientY);
          setContextMenu({
            kind: 'edge',
            ...coords,
            edgeId: edge.id,
          });
        }}
        onDoubleClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.classList.contains('react-flow__pane')) {
            const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
            addNodeWithNewEntity('character', {
              x: pos.x - 135,
              y: pos.y - 70,
            });
          }
        }}
        zoomOnDoubleClick={false}
        connectionMode={ConnectionMode.Loose}
        snapToGrid
        snapGrid={[15, 15]}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        minZoom={0.15}
        maxZoom={2.2}
        deleteKeyCode={['Delete', 'Backspace']}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.4}
          color={palette.gridDotHex}
        />
        {/* 左下：折りたたみ可能なズーム・ロックコントロール */}
        <div
          style={{ left: 15, bottom: 15 }}
          className="collapsible-controls-shell absolute z-20 flex flex-col items-start gap-1.5 select-none"
        >
          {!controlsCollapsed && <Controls />}
          <button
            type="button"
            onClick={toggleControlsCollapsed}
            title={
              controlsCollapsed
                ? 'ズーム・ロック操作バーを表示'
                : 'ズーム・ロック操作バーを折りたたむ'
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold shadow-md transition ${
              palette.isLight
                ? uiTheme === 'paper'
                  ? 'border-[#d6d0c0] bg-[#faf7ef]/95 text-stone-700 hover:bg-[#f2ede0]'
                  : 'border-slate-300 bg-white/95 text-slate-700 hover:bg-slate-100'
                : 'border-slate-700/80 bg-slate-900/95 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {controlsCollapsed ? (
              <>
                <SlidersHorizontal className="h-3 w-3" />
                <span>操作</span>
                <ChevronUp className="h-3 w-3 opacity-70" />
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3 opacity-70" />
                <span>隠す</span>
              </>
            )}
          </button>
        </div>

        {/* ドラッグ＆折りたたみ可能な全体図（MiniMap） */}
        <div
          ref={minimapShellRef}
          style={
            minimapPos
              ? { left: minimapPos.x, top: minimapPos.y }
              : { right: 16, bottom: 16 }
          }
          className={`draggable-minimap-shell absolute z-20 overflow-hidden rounded-xl border shadow-xl select-none ${
            palette.isLight
              ? uiTheme === 'paper'
                ? 'border-[#d6d0c0] bg-[#faf7ef]'
                : 'border-slate-300 bg-white'
              : 'border-slate-700/80 bg-slate-900'
          }`}
        >
          <div
            onPointerDown={handleMinimapPointerDown}
            onDoubleClick={resetMinimapPos}
            title="ドラッグして全体図の位置を移動（ダブルクリックで右下に戻す）"
            className={`flex items-center justify-between gap-2 px-2 py-1 text-[10px] font-semibold ${
              minimapCollapsed ? '' : 'border-b'
            } ${isDraggingMinimap ? 'cursor-grabbing' : 'cursor-grab'} ${
              palette.isLight
                ? uiTheme === 'paper'
                  ? 'border-[#e4dfd0] bg-[#f3eee2] text-stone-600'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
                : 'border-slate-800 bg-slate-950/90 text-slate-300'
            }`}
          >
            <span className="flex items-center gap-1">
              <GripHorizontal className="h-3 w-3 opacity-70" />
              <span>全体図</span>
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => fitView({ padding: 0.12, duration: 360 })}
                title="マップ全体を一画面に収めて表示"
                className={`rounded p-0.5 transition ${
                  palette.isLight
                    ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-800'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Maximize className="h-2.5 w-2.5" />
              </button>
              {minimapPos && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={resetMinimapPos}
                  title="全体図を右下の初期位置に戻す"
                  className={`rounded p-0.5 transition ${
                    palette.isLight
                      ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-800'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              )}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={toggleMinimapCollapsed}
                title={minimapCollapsed ? '全体図を展開する' : '全体図を折りたたむ'}
                className={`rounded p-0.5 transition ${
                  palette.isLight
                    ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-800'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {minimapCollapsed ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>
          {!minimapCollapsed && (
            <MiniMap
              pannable
              zoomable
              nodeColor={(node) => {
                const ent = node.data?.entityId
                  ? entityMap.get(String(node.data.entityId))
                  : undefined;
                const color = (ent?.color ??
                  node.data?.color ??
                  'indigo') as keyof typeof ACCENT_COLORS;
                return ACCENT_COLORS[color]?.hex ?? '#6366f1';
              }}
              maskColor={palette.minimapMask}
            />
          )}
        </div>
      </ReactFlow>
    </div>
  );
};
