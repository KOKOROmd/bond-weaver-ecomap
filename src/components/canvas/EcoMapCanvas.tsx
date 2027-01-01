import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  ConnectionMode,
  MarkerType,
  useReactFlow,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import {
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Link2,
  Maximize,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CharacterCardNode } from '../nodes/CharacterCardNode';
import { GroupFrameNode } from '../nodes/GroupFrameNode';
import { RelationEdge, type EdgeRenderMeta } from '../edges/RelationEdge';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import { ACCENT_COLORS, RELATION_TYPE_META, UI_THEMES } from '../../utils/colors';
import { getEcoNodeDimensions } from '../../utils/autoLayout';
import type { AppEcoEdge, AppEcoNode, EntityProfile } from '../../types/ecomap';

const nodeTypes: NodeTypes = {
  characterCard: CharacterCardNode,
  groupFrame: GroupFrameNode,
};

const edgeTypes: EdgeTypes = {
  relation: RelationEdge,
};

interface EcoMapCanvasProps {
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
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
  const hoveredNodeId = useEcoMapStore((s) => s.hoveredNodeId);
  const focusHighlightEnabled = useEcoMapStore((s) => s.focusHighlightEnabled);
  const setSelectedNodeId = useEcoMapStore((s) => s.setSelectedNodeId);
  const setSelectedEdgeId = useEcoMapStore((s) => s.setSelectedEdgeId);
  const setHoveredNodeId = useEcoMapStore((s) => s.setHoveredNodeId);

  const connectMode = useEcoMapStore((s) => s.connectMode);
  const connectSourceNodeId = useEcoMapStore((s) => s.connectSourceNodeId);
  const setConnectMode = useEcoMapStore((s) => s.setConnectMode);
  const handleConnectClickOnNode = useEcoMapStore(
    (s) => s.handleConnectClickOnNode
  );

  const pendingFocusNodeId = useEcoMapStore((s) => s.pendingFocusNodeId);
  const clearPendingFocus = useEcoMapStore((s) => s.clearPendingFocus);
  const pendingFitView = useEcoMapStore((s) => s.pendingFitView);
  const clearPendingFitView = useEcoMapStore((s) => s.clearPendingFitView);
  const addNodeWithNewEntity = useEcoMapStore((s) => s.addNodeWithNewEntity);
  const pushSnapshot = useEcoMapStore((s) => s.pushSnapshot);
  const undo = useEcoMapStore((s) => s.undo);
  const redo = useEcoMapStore((s) => s.redo);

  const { setCenter, fitView, screenToFlowPosition } = useReactFlow();
  const prevBoardIdRef = useRef<string>(board.id);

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

  // ボード切替・フォーカス指定・整列後のビュー調整
  useEffect(() => {
    const timer = setTimeout(() => {
      if (pendingFitView) {
        fitView({ padding: 0.16, duration: 360 });
        clearPendingFitView();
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
    pendingFitView,
    board.nodes,
    setCenter,
    fitView,
    clearPendingFocus,
    clearPendingFitView,
  ]);

  // Ctrl+Z / Ctrl+Y / Escape ショートカット
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && connectMode) {
        setConnectMode(false);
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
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
  }, [undo, redo, connectMode, setConnectMode]);

  // アクティブな関係フォーカス基準ノード（ホバー優先、なければ選択中カードノード）
  const activeFocusNodeId = useMemo(() => {
    if (!focusHighlightEnabled || connectMode) return null;
    const candidateId = hoveredNodeId ?? selectedNodeId;
    if (!candidateId) return null;
    const node = board.nodes.find((n) => n.id === candidateId);
    if (!node || node.data.kind === 'group') return null;
    return candidateId;
  }, [focusHighlightEnabled, connectMode, hoveredNodeId, selectedNodeId, board.nodes]);

  // ノードの描画レイヤー（zIndex）を統一管理：
  // グループ枠(-10) < 関係線(5〜12) < 通常ラベル(8〜14) < 人物・組織カード(20〜25) < 選択・ホバー中エッジラベル(35)
  // これにより人物・組織カードが関係線や通常ラベルに隠れて見えなくなる不具合を防ぐ
  const styledNodes: AppEcoNode[] = useMemo(() => {
    return board.nodes.map((node) => {
      if (node.data.kind === 'group') {
        return { ...node, zIndex: -10 };
      }
      const isSelected = node.selected || node.id === selectedNodeId;
      const isHovered = node.id === hoveredNodeId;
      const zIndex = isSelected ? 26 : isHovered ? 24 : node.data.isFocus ? 22 : 20;
      return { ...node, zIndex };
    });
  }, [board.nodes, selectedNodeId, hoveredNodeId]);

  // エッジのハンドル方向・辺に沿った接続点の自動分散・起点名・フォーカス強調を計算
  const styledEdges: AppEcoEdge[] = useMemo(() => {
    const nodeMap = new Map(board.nodes.map((n) => [n.id, n]));
    const centerMap = new Map<string, { cx: number; cy: number; w: number; h: number }>();
    for (const n of board.nodes) {
      const dim = getEcoNodeDimensions(n, entityMap);
      centerMap.set(n.id, {
        cx: n.position.x + dim.width / 2,
        cy: n.position.y + dim.height / 2,
        w: dim.width,
        h: dim.height,
      });
    }

    // 1. まず各エッジの接続辺（top/right/bottom/left）を決定
    const resolved = board.edges.map((edge) => {
      const srcC = centerMap.get(edge.source);
      const tgtC = centerMap.get(edge.target);

      let sourceHandle = edge.sourceHandle;
      let targetHandle = edge.targetHandle;

      if (!sourceHandle && !targetHandle && srcC && tgtC) {
        const dx = tgtC.cx - srcC.cx;
        const dy = tgtC.cy - srcC.cy;
        if (Math.abs(dx) >= Math.abs(dy)) {
          if (dx >= 0) {
            sourceHandle = 'right';
            targetHandle = 'left';
          } else {
            sourceHandle = 'left';
            targetHandle = 'right';
          }
        } else {
          if (dy >= 0) {
            sourceHandle = 'bottom';
            targetHandle = 'top';
          } else {
            sourceHandle = 'top';
            targetHandle = 'bottom';
          }
        }
      }

      return {
        edge,
        sourceHandle: sourceHandle || 'right',
        targetHandle: targetHandle || 'left',
      };
    });

    // 2. 案1：同じノードの同じ辺に集まる全エッジを収集し、相手ノードの位置順に等間隔分散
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
      const otherC = centerMap.get(otherNodeId);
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
      const dim = centerMap.get(nodeId);
      const sideSpan =
        side === 'top' || side === 'bottom'
          ? (dim?.w ?? 276) * 0.66
          : (dim?.h ?? 160) * 0.64;

      // 相手ノードの座標順に並べることでエッジ交差も同時に最小化
      slots.sort((a, b) => a.otherCoord - b.otherCoord);
      const count = slots.length;
      const step = Math.min(44, sideSpan / Math.max(1, count - 1));
      const totalSpan = step * (count - 1);

      slots.forEach((slot, idx) => {
        const offset = Math.round(-totalSpan / 2 + idx * step);
        offsetMap.set(`${slot.edgeId}::${slot.end}`, offset);
      });
    }

    // 3. 最終エッジ配列を構築
    return resolved.map(({ edge, sourceHandle, targetHandle }) => {
      const d = edge.data;
      const relMeta =
        RELATION_TYPE_META[d?.relationType ?? 'neutral'] ??
        RELATION_TYPE_META.neutral;
      const colorKey = d?.color ?? relMeta.defaultColor;
      const strokeHex = edge.selected
        ? palette.selectedEdgeHex
        : ACCENT_COLORS[colorKey]?.hex ?? palette.defaultEdgeHex;

      const isConnectedToFocus =
        activeFocusNodeId !== null &&
        (edge.source === activeFocusNodeId || edge.target === activeFocusNodeId);

      const focusState: EdgeRenderMeta['focusState'] =
        activeFocusNodeId === null
          ? 'normal'
          : isConnectedToFocus
          ? 'highlighted'
          : 'dimmed';

      const strength = d?.strength ?? relMeta.defaultStrength;
      const baseWidth = 1.4 + strength * 0.55;
      const strokeWidth =
        edge.selected || focusState === 'highlighted'
          ? Math.max(3.2, baseWidth + 1.0)
          : baseWidth;

      const dir = d?.direction ?? 'bidirectional';
      const showEndArrow =
        dir === 'unidirectional' || dir === 'bidirectional' || dir === 'asymmetric';
      const showStartArrow = dir === 'bidirectional' || dir === 'asymmetric';

      const renderMeta: EdgeRenderMeta = {
        sourceOffset: offsetMap.get(`${edge.id}::source`) ?? 0,
        targetOffset: offsetMap.get(`${edge.id}::target`) ?? 0,
        sourceShortName: getShortDisplayName(nodeMap.get(edge.source), entityMap),
        targetShortName: getShortDisplayName(nodeMap.get(edge.target), entityMap),
        focusState,
      };

      return {
        ...edge,
        type: 'relation',
        sourceHandle,
        targetHandle,
        reconnectable: true,
        zIndex: focusState === 'highlighted' || edge.selected ? 12 : 5,
        animated: Boolean(d?.animated),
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
          strokeDasharray: d?.dashed && !d?.zigzag ? '6 5' : undefined,
        },
      };
    });
  }, [board.edges, board.nodes, entityMap, palette, activeFocusNodeId]);

  return (
    <div
      ref={canvasWrapperRef}
      style={{ backgroundColor: palette.canvasBgHex }}
      className="relative h-full w-full flex-1 transition-colors duration-200"
    >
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
        onNodeClick={(_e, node) => {
          if (connectMode && node.data.kind !== 'group') {
            handleConnectClickOnNode(node.id);
            return;
          }
          setSelectedNodeId(node.id);
        }}
        onEdgeClick={(_e, edge) => setSelectedEdgeId(edge.id)}
        onPaneClick={() => {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setHoveredNodeId(null);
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
