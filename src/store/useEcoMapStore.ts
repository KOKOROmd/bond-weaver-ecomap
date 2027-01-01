import { create } from 'zustand';
import {
  reconnectEdge,
  type OnNodesChange,
  type OnEdgesChange,
  type Connection,
} from '@xyflow/react';
import type {
  AccentColor,
  AppEcoEdge,
  AppEcoNode,
  CustomFieldDefinition,
  EcoEdgeData,
  EcoMapBoard,
  EcoMapProject,
  EcoNodeData,
  EcoNodeKind,
  EcoProjectPreset,
  EntityProfile,
  RelationDirection,
  RelationType,
  UiThemeMode,
} from '../types/ecomap';
import {
  createBlankProject,
  createSampleEcoProject,
  ECO_PRESET_META,
} from '../data/presets';
import { ECO_NODE_KIND_META, RELATION_TYPE_META } from '../utils/colors';
import {
  computeAffiliationGridLayout,
  computeCircleEcoLayout,
  computeGenogramLayout,
  computeRadialEcoLayout,
  DEFAULT_OVERLAP_PADDING,
  fitGroupsToLinkedNodes,
  getEcoNodeDimensions,
  resolveEcoNodeOverlaps,
} from '../utils/autoLayout';

const STORAGE_KEY = 'bondweaver_projects_v1';
const ACTIVE_PROJECT_KEY = 'bondweaver_active_project_id_v1';
const UI_THEME_KEY = 'bondweaver_ui_theme_v1';

interface BoardSnapshot {
  boardId: string;
  nodes: AppEcoNode[];
  edges: AppEcoEdge[];
}

interface StoredState {
  projects: EcoMapProject[];
  activeProjectId: string;
  uiTheme: UiThemeMode;
}

function loadInitialState(): StoredState {
  let uiTheme: UiThemeMode = 'dark';
  try {
    const savedTheme = localStorage.getItem(UI_THEME_KEY) as UiThemeMode | null;
    if (savedTheme === 'light' || savedTheme === 'paper' || savedTheme === 'dark') {
      uiTheme = savedTheme;
    }
  } catch {
    // ignore
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as EcoMapProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const savedActive = localStorage.getItem(ACTIVE_PROJECT_KEY);
        const validActive =
          parsed.find((p) => p.id === savedActive)?.id ?? parsed[0].id;
        return { projects: parsed, activeProjectId: validActive, uiTheme };
      }
    }
  } catch (e) {
    console.warn('Failed to parse saved ecomap projects:', e);
  }

  const sample = createSampleEcoProject();
  return { projects: [sample], activeProjectId: sample.id, uiTheme };
}

function persistProjects(projects: EcoMapProject[], activeProjectId: string) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
  } catch (e) {
    console.warn('Failed to save ecomap projects:', e);
  }
}

export interface EcoMapStoreState {
  projects: EcoMapProject[];
  activeProjectId: string;
  uiTheme: UiThemeMode;

  // Selection, Connect Mode & Navigation
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  hoveredNodeId: string | null;
  focusHighlightEnabled: boolean;
  connectMode: boolean;
  connectSourceNodeId: string | null;
  defaultRelationType: RelationType;
  pendingFocusNodeId: string | null;
  pendingFitView: boolean;
  boardHistory: string[];

  // Undo / Redo (現在のボード単位)
  past: BoardSnapshot[];
  future: BoardSnapshot[];

  // Search & Filter
  searchQuery: string;
  filterAffiliation: string;
  filterKind: EcoNodeKind | '';

  // Getters
  getActiveProject: () => EcoMapProject;
  getActiveBoard: () => EcoMapBoard;
  getEntityById: (entityId?: string) => EntityProfile | undefined;

  // Theme
  setUiTheme: (theme: UiThemeMode) => void;

  // Project actions
  switchProject: (projectId: string) => void;
  createProject: (name: string, preset: EcoProjectPreset) => void;
  resetSampleProject: () => void;
  deleteProject: (projectId: string) => void;
  updateProjectMeta: (
    patch: Partial<
      Pick<
        EcoMapProject,
        'name' | 'subtitle' | 'affiliationLabel' | 'roleLabel' | 'eraLabel'
      >
    >
  ) => void;
  importProjectJson: (project: EcoMapProject) => void;

  // Custom fields
  addCustomField: (field: Omit<CustomFieldDefinition, 'id'>) => void;
  updateCustomField: (id: string, patch: Partial<CustomFieldDefinition>) => void;
  removeCustomField: (id: string) => void;
  applyPresetCustomFields: (preset: EcoProjectPreset) => void;

  // Entity Registry (プロジェクト共通キャラクター・要素マスター)
  createEntity: (
    kind: Exclude<EcoNodeKind, 'group'>,
    overrides?: Partial<EntityProfile>
  ) => EntityProfile;
  updateEntity: (entityId: string, patch: Partial<EntityProfile>) => void;
  deleteEntity: (entityId: string) => void;
  placeEntityOnActiveBoard: (
    entityId: string,
    position?: { x: number; y: number }
  ) => string;

  // Board actions
  setActiveBoard: (
    boardId: string,
    focusNodeId?: string,
    recordHistory?: boolean
  ) => void;
  goBackBoard: () => void;
  clearPendingFocus: () => void;
  requestFitView: () => void;
  clearPendingFitView: () => void;
  addBoard: (params: {
    name: string;
    category: string;
    eraOrScope?: string;
    color?: AccentColor;
  }) => string;
  createFocusEcoMapBoard: (params: {
    centerEntityId?: string;
    newCenterName?: string;
    boardName?: string;
    includeRelated?: boolean;
  }) => string;
  duplicateBoard: (boardId: string) => string;
  updateBoardMeta: (
    boardId: string,
    patch: Partial<
      Pick<
        EcoMapBoard,
        'name' | 'category' | 'eraOrScope' | 'color' | 'description'
      >
    >
  ) => void;
  deleteBoard: (boardId: string) => void;
  moveBoardOrder: (boardId: string, direction: 'up' | 'down') => void;

  // Selection & Connect Mode
  setSelectedNodeId: (id: string | null) => void;
  setSelectedEdgeId: (id: string | null) => void;
  setHoveredNodeId: (id: string | null) => void;
  setFocusHighlightEnabled: (enabled: boolean) => void;
  setConnectMode: (enabled: boolean) => void;
  setDefaultRelationType: (type: RelationType) => void;
  startConnectFromNode: (nodeId: string) => void;
  handleConnectClickOnNode: (targetNodeId: string) => void;
  connectNodesDirect: (
    sourceId: string,
    targetId: string,
    options?: Partial<EcoEdgeData>
  ) => string | null;
  disconnectBetweenNodes: (nodeA: string, nodeB: string) => void;
  disconnectAllNodeEdges: (nodeId: string) => void;

  // Filter
  setSearchQuery: (q: string) => void;
  setFilterAffiliation: (aff: string) => void;
  setFilterKind: (kind: EcoNodeKind | '') => void;

  // History
  pushSnapshot: () => void;
  undo: () => void;
  redo: () => void;

  // React Flow handlers
  onNodesChange: OnNodesChange<AppEcoNode>;
  onEdgesChange: OnEdgesChange<AppEcoEdge>;
  onConnect: (connection: Connection) => void;
  onReconnect: (oldEdge: AppEcoEdge, newConnection: Connection) => void;

  // Node & Edge operations
  addNodeWithNewEntity: (
    kind: EcoNodeKind,
    position?: { x: number; y: number },
    entityOverrides?: Partial<EntityProfile>
  ) => string;
  addConnectedCharacter: (
    parentNodeId: string,
    relationType?: RelationType,
    label?: string
  ) => void;
  addGroupFrameBatch: (params: {
    titles: string[];
    orientation: 'horizontal' | 'vertical';
    color: AccentColor;
  }) => void;
  duplicateNode: (nodeId: string) => void;
  updateNodeData: (nodeId: string, patch: Partial<EcoNodeData>) => void;
  setFocusNode: (nodeId: string, applyRadialLayout?: boolean) => void;
  toggleNodeMinimized: (nodeId: string) => void;
  setAllNodesMinimized: (minimized: boolean) => void;
  updateGroupDimensions: (nodeId: string, width: number, height: number) => void;
  // 陣営・エリア枠とノードのリンク管理
  linkNodeToGroup: (nodeId: string, groupId: string | undefined) => void;
  autoLinkGroupByAffiliation: (groupId: string) => number;
  captureNodesInsideGroup: (groupId: string) => number;
  fitGroupToMembers: (groupId?: string) => void;
  deleteNode: (nodeId: string) => void;
  updateEdgeData: (edgeId: string, patch: Partial<EcoEdgeData>) => void;
  swapEdgeDirection: (edgeId: string) => void;
  deleteEdge: (edgeId: string) => void;

  // Auto layouts
  autoLayoutActiveBoard: (
    mode: 'radial' | 'circle' | 'affiliation' | 'genogram'
  ) => void;
  resolveOverlapsActiveBoard: () => void;
}

const initial = loadInitialState();

function buildDefaultEdgeData(
  relationType: RelationType = 'trust',
  overrides: Partial<EcoEdgeData> = {}
): EcoEdgeData {
  const meta = RELATION_TYPE_META[relationType] ?? RELATION_TYPE_META.trust;
  const direction: RelationDirection =
    overrides.direction ??
    (relationType === 'tension' || relationType === 'weak'
      ? 'unidirectional'
      : 'bidirectional');

  return {
    relationType,
    direction,
    label: overrides.label ?? '',
    reverseLabel: overrides.reverseLabel ?? '',
    strength: overrides.strength ?? meta.defaultStrength,
    description: overrides.description ?? '',
    color: overrides.color ?? meta.defaultColor,
    curveStyle: overrides.curveStyle ?? 'bezier',
    dashed: overrides.dashed ?? meta.defaultDashed,
    zigzag: overrides.zigzag ?? meta.defaultZigzag,
    animated: overrides.animated ?? false,
  };
}

export const useEcoMapStore = create<EcoMapStoreState>((set, get) => {
  const updateActiveProject = (
    updater: (proj: EcoMapProject) => EcoMapProject
  ) => {
    set((state) => {
      const nextProjects = state.projects.map((p) =>
        p.id === state.activeProjectId
          ? { ...updater(p), updatedAt: new Date().toISOString() }
          : p
      );
      persistProjects(nextProjects, state.activeProjectId);
      return { projects: nextProjects };
    });
  };

  const updateActiveBoard = (updater: (board: EcoMapBoard) => EcoMapBoard) => {
    updateActiveProject((proj) => ({
      ...proj,
      boards: proj.boards.map((b) =>
        b.id === proj.activeBoardId
          ? { ...updater(b), updatedAt: new Date().toISOString() }
          : b
      ),
    }));
  };

  return {
    projects: initial.projects,
    activeProjectId: initial.activeProjectId,
    uiTheme: initial.uiTheme,
    selectedNodeId: null,
    selectedEdgeId: null,
    hoveredNodeId: null,
    focusHighlightEnabled: true,
    connectMode: false,
    connectSourceNodeId: null,
    defaultRelationType: 'trust',
    pendingFocusNodeId: null,
    pendingFitView: false,
    boardHistory: [],
    past: [],
    future: [],
    searchQuery: '',
    filterAffiliation: '',
    filterKind: '',

    getActiveProject: () => {
      const state = get();
      return (
        state.projects.find((p) => p.id === state.activeProjectId) ??
        state.projects[0]
      );
    },

    getActiveBoard: () => {
      const proj = get().getActiveProject();
      return (
        proj.boards.find((b) => b.id === proj.activeBoardId) ?? proj.boards[0]
      );
    },

    getEntityById: (entityId) => {
      if (!entityId) return undefined;
      return get()
        .getActiveProject()
        .entities.find((e) => e.id === entityId);
    },

    setUiTheme: (theme) => {
      try {
        localStorage.setItem(UI_THEME_KEY, theme);
      } catch {
        // ignore
      }
      set({ uiTheme: theme });
    },

    switchProject: (projectId) => {
      set((state) => {
        if (!state.projects.some((p) => p.id === projectId)) return state;
        persistProjects(state.projects, projectId);
        return {
          activeProjectId: projectId,
          selectedNodeId: null,
          selectedEdgeId: null,
          connectMode: false,
          connectSourceNodeId: null,
          pendingFocusNodeId: null,
          boardHistory: [],
          past: [],
          future: [],
          searchQuery: '',
          filterAffiliation: '',
          filterKind: '',
        };
      });
    },

    createProject: (name, preset) => {
      const newProj = createBlankProject(name, preset);
      set((state) => {
        const next = [...state.projects, newProj];
        persistProjects(next, newProj.id);
        return {
          projects: next,
          activeProjectId: newProj.id,
          selectedNodeId: null,
          selectedEdgeId: null,
          connectMode: false,
          connectSourceNodeId: null,
          boardHistory: [],
          past: [],
          future: [],
        };
      });
    },

    resetSampleProject: () => {
      const sample = createSampleEcoProject();
      sample.id = `eco_sample_${Date.now()}`;
      set((state) => {
        const next = [...state.projects, sample];
        persistProjects(next, sample.id);
        return {
          projects: next,
          activeProjectId: sample.id,
          selectedNodeId: null,
          selectedEdgeId: null,
          connectMode: false,
          connectSourceNodeId: null,
          boardHistory: [],
          past: [],
          future: [],
        };
      });
    },

    deleteProject: (projectId) => {
      set((state) => {
        if (state.projects.length <= 1) return state;
        const next = state.projects.filter((p) => p.id !== projectId);
        const nextActive =
          state.activeProjectId === projectId ? next[0].id : state.activeProjectId;
        persistProjects(next, nextActive);
        return {
          projects: next,
          activeProjectId: nextActive,
          selectedNodeId: null,
          selectedEdgeId: null,
          connectMode: false,
          connectSourceNodeId: null,
          boardHistory: [],
          past: [],
          future: [],
        };
      });
    },

    updateProjectMeta: (patch) => {
      updateActiveProject((proj) => ({ ...proj, ...patch }));
    },

    importProjectJson: (project) => {
      const imported: EcoMapProject = {
        ...project,
        schemaVersion: 1,
        moduleType: 'ecomap',
        id: `eco_import_${Date.now()}`,
        updatedAt: new Date().toISOString(),
      };
      set((state) => {
        const next = [...state.projects, imported];
        persistProjects(next, imported.id);
        return {
          projects: next,
          activeProjectId: imported.id,
          selectedNodeId: null,
          selectedEdgeId: null,
          connectMode: false,
          connectSourceNodeId: null,
          boardHistory: [],
          past: [],
          future: [],
        };
      });
    },

    addCustomField: (field) => {
      const newField: CustomFieldDefinition = {
        ...field,
        id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      updateActiveProject((proj) => ({
        ...proj,
        customFields: [...proj.customFields, newField],
      }));
    },

    updateCustomField: (id, patch) => {
      updateActiveProject((proj) => ({
        ...proj,
        customFields: proj.customFields.map((f) =>
          f.id === id ? { ...f, ...patch } : f
        ),
      }));
    },

    removeCustomField: (id) => {
      updateActiveProject((proj) => ({
        ...proj,
        customFields: proj.customFields.filter((f) => f.id !== id),
      }));
    },

    applyPresetCustomFields: (preset) => {
      const meta = ECO_PRESET_META[preset];
      updateActiveProject((proj) => {
        const existingNames = new Set(proj.customFields.map((f) => f.name));
        const additions = meta.fields
          .filter((f) => !existingNames.has(f.name))
          .map((f) => ({
            ...f,
            id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          }));
        return {
          ...proj,
          preset,
          affiliationLabel: meta.affiliationLabel,
          roleLabel: meta.roleLabel,
          eraLabel: meta.eraLabel,
          customFields: [...proj.customFields, ...additions],
        };
      });
    },

    createEntity: (kind, overrides = {}) => {
      const meta = ECO_NODE_KIND_META[kind];
      const now = new Date().toISOString();
      const emojiDefaults: Record<Exclude<EcoNodeKind, 'group'>, string> = {
        character: '👤',
        organization: '🏛️',
        place: '📍',
        concept: '✨',
        note: '📝',
      };
      const entity: EntityProfile = {
        id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        name: overrides.name ?? `新しい${meta.shortLabel}`,
        ruby: overrides.ruby ?? '',
        avatarDataUrl: overrides.avatarDataUrl,
        avatarEmoji: overrides.avatarEmoji ?? emojiDefaults[kind],
        role: overrides.role ?? '',
        affiliation: overrides.affiliation ?? '',
        ageOrSpec: overrides.ageOrSpec ?? '',
        genderOrType: overrides.genderOrType ?? '',
        tagline: overrides.tagline ?? '',
        bio: overrides.bio ?? '',
        tags: overrides.tags ?? [],
        color: overrides.color ?? meta.defaultColor,
        customValues: overrides.customValues ?? {},
        externalRefs: overrides.externalRefs ?? [],
        updatedAt: now,
      };
      updateActiveProject((proj) => ({
        ...proj,
        entities: [...proj.entities, entity],
      }));
      return entity;
    },

    updateEntity: (entityId, patch) => {
      const now = new Date().toISOString();
      updateActiveProject((proj) => ({
        ...proj,
        entities: proj.entities.map((e) =>
          e.id === entityId ? { ...e, ...patch, updatedAt: now } : e
        ),
      }));
    },

    deleteEntity: (entityId) => {
      updateActiveProject((proj) => ({
        ...proj,
        entities: proj.entities.filter((e) => e.id !== entityId),
        boards: proj.boards.map((b) => {
          const removedIds = new Set(
            b.nodes
              .filter((n) => n.data.entityId === entityId)
              .map((n) => n.id)
          );
          if (removedIds.size === 0) return b;
          return {
            ...b,
            nodes: b.nodes.filter((n) => !removedIds.has(n.id)),
            edges: b.edges.filter(
              (e) => !removedIds.has(e.source) && !removedIds.has(e.target)
            ),
          };
        }),
      }));
      set({ selectedNodeId: null, selectedEdgeId: null });
    },

    placeEntityOnActiveBoard: (entityId, position) => {
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const entity = proj.entities.find((e) => e.id === entityId);
      if (!entity) return '';

      // すでに同ボード上に配置されている場合はそのノードにフォーカス
      const existing = board.nodes.find((n) => n.data.entityId === entityId);
      if (existing) {
        set({
          selectedNodeId: existing.id,
          selectedEdgeId: null,
          pendingFocusNodeId: existing.id,
        });
        return existing.id;
      }

      get().pushSnapshot();
      const cardCount = board.nodes.filter((n) => n.data.kind !== 'group').length;
      const pos = position ?? {
        x: 180 + (cardCount % 4) * 300,
        y: 120 + Math.floor(cardCount / 4) * 210,
      };
      const nodeId = `node_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const newNode: AppEcoNode = {
        id: nodeId,
        type: 'characterCard',
        position: pos,
        data: {
          kind: entity.kind,
          entityId: entity.id,
          statusNote: '',
        },
      };

      updateActiveBoard((b) => ({
        ...b,
        nodes: [...b.nodes, newNode],
      }));
      set({
        selectedNodeId: nodeId,
        selectedEdgeId: null,
        pendingFocusNodeId: nodeId,
      });
      return nodeId;
    },

    setActiveBoard: (boardId, focusNodeId, recordHistory = true) => {
      const proj = get().getActiveProject();
      if (!proj.boards.some((b) => b.id === boardId)) return;
      const prevBoardId = proj.activeBoardId;

      updateActiveProject((p) => ({ ...p, activeBoardId: boardId }));
      set((state) => ({
        selectedNodeId: focusNodeId ?? null,
        selectedEdgeId: null,
        connectMode: false,
        connectSourceNodeId: null,
        pendingFocusNodeId: focusNodeId ?? null,
        boardHistory:
          recordHistory && prevBoardId !== boardId
            ? [...state.boardHistory.slice(-15), prevBoardId]
            : state.boardHistory,
        past: [],
        future: [],
      }));
    },

    goBackBoard: () => {
      const { boardHistory } = get();
      if (boardHistory.length === 0) return;
      const prevBoardId = boardHistory[boardHistory.length - 1];
      set({ boardHistory: boardHistory.slice(0, -1) });
      get().setActiveBoard(prevBoardId, undefined, false);
    },

    clearPendingFocus: () => set({ pendingFocusNodeId: null }),
    requestFitView: () => set({ pendingFitView: true }),
    clearPendingFitView: () => set({ pendingFitView: false }),

    addBoard: ({ name, category, eraOrScope = '', color = 'indigo' }) => {
      const id = `board_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const now = new Date().toISOString();
      const newBoard: EcoMapBoard = {
        id,
        name: name.trim() || '新規エコマップ',
        category: category.trim() || '全体相関図',
        eraOrScope,
        description: '',
        color,
        nodes: [],
        edges: [],
        updatedAt: now,
      };
      updateActiveProject((proj) => ({
        ...proj,
        boards: [...proj.boards, newBoard],
        activeBoardId: id,
      }));
      set({
        selectedNodeId: null,
        selectedEdgeId: null,
        connectSourceNodeId: null,
        past: [],
        future: [],
      });
      return id;
    },

    createFocusEcoMapBoard: ({
      centerEntityId,
      newCenterName,
      boardName,
      includeRelated = true,
    }) => {
      const proj = get().getActiveProject();
      const sourceBoard = get().getActiveBoard();

      let centerEntity = centerEntityId
        ? proj.entities.find((e) => e.id === centerEntityId)
        : undefined;

      if (!centerEntity) {
        centerEntity = get().createEntity('character', {
          name: newCenterName?.trim() || '中心人物',
          role: '中心人物',
          avatarEmoji: '⭐',
          color: 'amber',
        });
      }

      const latestProj = get().getActiveProject();
      const entityMap = new Map(latestProj.entities.map((e) => [e.id, e]));
      const now = new Date().toISOString();
      const boardId = `board_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const centerNodeId = `node_focus_${Date.now()}`;

      const nodes: AppEcoNode[] = [
        {
          id: centerNodeId,
          type: 'characterCard',
          position: { x: 760, y: 460 },
          data: {
            kind: centerEntity.kind,
            entityId: centerEntity.id,
            isFocus: true,
            statusNote: '',
          },
        },
      ];
      const edges: AppEcoEdge[] = [];

      if (includeRelated) {
        // 現在のボード（なければプロジェクト内他ボード）から中心人物と直接繋がる要素と関係線を抽出
        const candidateBoards = [
          sourceBoard,
          ...latestProj.boards.filter((b) => b.id !== sourceBoard.id),
        ];

        const entityToNewNodeId = new Map<string, string>();
        entityToNewNodeId.set(centerEntity.id, centerNodeId);
        const addedEdgePairs = new Set<string>();

        for (const b of candidateBoards) {
          const origCenterNode = b.nodes.find(
            (n) => n.data.kind !== 'group' && n.data.entityId === centerEntity.id
          );
          if (!origCenterNode) continue;

          const relatedEdges = b.edges.filter(
            (e) => e.source === origCenterNode.id || e.target === origCenterNode.id
          );

          for (const e of relatedEdges) {
            const otherOrigId =
              e.source === origCenterNode.id ? e.target : e.source;
            const otherOrigNode = b.nodes.find((n) => n.id === otherOrigId);
            if (!otherOrigNode || otherOrigNode.data.kind === 'group') continue;

            const otherKey = otherOrigNode.data.entityId ?? otherOrigNode.id;
            let otherNewId = entityToNewNodeId.get(otherKey);
            if (!otherNewId) {
              otherNewId = `node_${Date.now()}_${nodes.length}_${Math.random()
                .toString(36)
                .slice(2, 5)}`;
              entityToNewNodeId.set(otherKey, otherNewId);
              nodes.push({
                id: otherNewId,
                type: 'characterCard',
                position: { x: 200, y: 200 },
                data: {
                  kind: otherOrigNode.data.kind,
                  entityId: otherOrigNode.data.entityId,
                  title: otherOrigNode.data.title,
                  color: otherOrigNode.data.color,
                  statusNote: otherOrigNode.data.statusNote ?? '',
                  isFocus: false,
                },
              });
            }

            const newSource =
              e.source === origCenterNode.id ? centerNodeId : otherNewId;
            const newTarget =
              e.target === origCenterNode.id ? centerNodeId : otherNewId;
            const pairKey = `${newSource}->${newTarget}::${e.data?.label ?? ''}`;
            if (addedEdgePairs.has(pairKey)) continue;
            addedEdgePairs.add(pairKey);

            edges.push({
              id: `rel_${Date.now()}_${edges.length}_${Math.random()
                .toString(36)
                .slice(2, 5)}`,
              source: newSource,
              target: newTarget,
              type: 'relation',
              data: e.data ? { ...e.data } : buildDefaultEdgeData(),
            });
          }
        }
      }

      const layoutedNodes = computeRadialEcoLayout(
        nodes,
        edges,
        entityMap,
        centerNodeId
      );

      const newBoard: EcoMapBoard = {
        id: boardId,
        name: boardName?.trim() || `${centerEntity.name} 中心エコマップ`,
        category: '人物中心エコマップ',
        eraOrScope: sourceBoard.eraOrScope || '',
        description: `${centerEntity.name}を中心人物に配置したエコマップ`,
        color: centerEntity.color || 'amber',
        layoutMode: 'radial',
        nodes: layoutedNodes,
        edges,
        updatedAt: now,
      };

      const prevBoardId = latestProj.activeBoardId;
      updateActiveProject((p) => ({
        ...p,
        boards: [...p.boards, newBoard],
        activeBoardId: boardId,
      }));

      set((state) => ({
        selectedNodeId: centerNodeId,
        selectedEdgeId: null,
        connectMode: false,
        connectSourceNodeId: null,
        pendingFocusNodeId: null,
        pendingFitView: true,
        boardHistory: [...state.boardHistory.slice(-15), prevBoardId],
        past: [],
        future: [],
      }));

      return boardId;
    },

    duplicateBoard: (boardId) => {
      const proj = get().getActiveProject();
      const target = proj.boards.find((b) => b.id === boardId);
      if (!target) return boardId;

      const newId = `board_${Date.now()}`;
      const idMap = new Map<string, string>();
      target.nodes.forEach((n, idx) => {
        idMap.set(n.id, `node_${Date.now()}_${idx}`);
      });

      const clonedNodes: AppEcoNode[] = target.nodes.map((n) => ({
        ...n,
        id: idMap.get(n.id)!,
        selected: false,
        data: { ...n.data },
      }));

      const clonedEdges: AppEcoEdge[] = target.edges.map((e, idx) => ({
        ...e,
        id: `edge_${Date.now()}_${idx}`,
        source: idMap.get(e.source) ?? e.source,
        target: idMap.get(e.target) ?? e.target,
        selected: false,
        data: e.data ? { ...e.data } : buildDefaultEdgeData(),
      }));

      const copy: EcoMapBoard = {
        ...target,
        id: newId,
        name: `${target.name}（複製）`,
        nodes: clonedNodes,
        edges: clonedEdges,
        updatedAt: new Date().toISOString(),
      };

      updateActiveProject((p) => ({
        ...p,
        boards: [...p.boards, copy],
        activeBoardId: newId,
      }));
      set({ selectedNodeId: null, selectedEdgeId: null, past: [], future: [] });
      return newId;
    },

    updateBoardMeta: (boardId, patch) => {
      updateActiveProject((proj) => ({
        ...proj,
        boards: proj.boards.map((b) =>
          b.id === boardId
            ? { ...b, ...patch, updatedAt: new Date().toISOString() }
            : b
        ),
      }));
    },

    deleteBoard: (boardId) => {
      const proj = get().getActiveProject();
      if (proj.boards.length <= 1) return;
      const remaining = proj.boards.filter((b) => b.id !== boardId);
      const nextActive =
        proj.activeBoardId === boardId ? remaining[0].id : proj.activeBoardId;
      updateActiveProject((p) => ({
        ...p,
        boards: remaining,
        activeBoardId: nextActive,
      }));
      set({ selectedNodeId: null, selectedEdgeId: null, past: [], future: [] });
    },

    moveBoardOrder: (boardId, direction) => {
      updateActiveProject((proj) => {
        const idx = proj.boards.findIndex((b) => b.id === boardId);
        if (idx === -1) return proj;
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= proj.boards.length) return proj;
        const nextBoards = [...proj.boards];
        [nextBoards[idx], nextBoards[swapIdx]] = [
          nextBoards[swapIdx],
          nextBoards[idx],
        ];
        return { ...proj, boards: nextBoards };
      });
    },

    setSelectedNodeId: (id) =>
      set({ selectedNodeId: id, selectedEdgeId: id ? null : get().selectedEdgeId }),
    setSelectedEdgeId: (id) =>
      set({ selectedEdgeId: id, selectedNodeId: id ? null : get().selectedNodeId }),
    setHoveredNodeId: (id) => set({ hoveredNodeId: id }),
    setFocusHighlightEnabled: (enabled) => set({ focusHighlightEnabled: enabled }),

    setConnectMode: (enabled) =>
      set({
        connectMode: enabled,
        connectSourceNodeId: enabled ? get().selectedNodeId : null,
      }),

    setDefaultRelationType: (type) => set({ defaultRelationType: type }),

    startConnectFromNode: (nodeId) =>
      set((state) => {
        if (state.connectMode && state.connectSourceNodeId === nodeId) {
          return { connectMode: false, connectSourceNodeId: null };
        }
        return {
          connectMode: true,
          connectSourceNodeId: nodeId,
          selectedNodeId: nodeId,
          selectedEdgeId: null,
        };
      }),

    handleConnectClickOnNode: (targetNodeId) => {
      const { connectSourceNodeId, defaultRelationType } = get();
      const board = get().getActiveBoard();
      const targetNode = board.nodes.find((n) => n.id === targetNodeId);
      if (!targetNode || targetNode.data.kind === 'group') return;

      if (!connectSourceNodeId) {
        set({ connectSourceNodeId: targetNodeId, selectedNodeId: targetNodeId });
        return;
      }

      if (connectSourceNodeId === targetNodeId) {
        set({ connectSourceNodeId: null });
        return;
      }

      const existing = board.edges.filter(
        (e) =>
          (e.source === connectSourceNodeId && e.target === targetNodeId) ||
          (e.source === targetNodeId && e.target === connectSourceNodeId)
      );

      if (existing.length > 0) {
        get().disconnectBetweenNodes(connectSourceNodeId, targetNodeId);
      } else {
        const edgeId = get().connectNodesDirect(
          connectSourceNodeId,
          targetNodeId,
          { relationType: defaultRelationType }
        );
        if (edgeId) {
          set({ selectedEdgeId: edgeId, selectedNodeId: null });
        }
      }
    },

    connectNodesDirect: (sourceId, targetId, options = {}) => {
      if (sourceId === targetId) return null;
      const board = get().getActiveBoard();
      const alreadyExists = board.edges.some(
        (e) => e.source === sourceId && e.target === targetId
      );
      if (alreadyExists) return null;

      get().pushSnapshot();
      const relType = options.relationType ?? get().defaultRelationType;
      const edgeId = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newEdge: AppEcoEdge = {
        id: edgeId,
        source: sourceId,
        target: targetId,
        type: 'relation',
        data: buildDefaultEdgeData(relType, options),
      };
      updateActiveBoard((b) => ({
        ...b,
        edges: [...b.edges, newEdge],
      }));
      return edgeId;
    },

    disconnectBetweenNodes: (nodeA, nodeB) => {
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.filter(
          (e) =>
            !(
              (e.source === nodeA && e.target === nodeB) ||
              (e.source === nodeB && e.target === nodeA)
            )
        ),
      }));
    },

    disconnectAllNodeEdges: (nodeId) => {
      const board = get().getActiveBoard();
      const hasEdges = board.edges.some(
        (e) => e.source === nodeId || e.target === nodeId
      );
      if (!hasEdges) return;
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.filter(
          (e) => e.source !== nodeId && e.target !== nodeId
        ),
      }));
    },

    setSearchQuery: (q) => set({ searchQuery: q }),
    setFilterAffiliation: (aff) => set({ filterAffiliation: aff }),
    setFilterKind: (kind) => set({ filterKind: kind }),

    pushSnapshot: () => {
      const board = get().getActiveBoard();
      const snap: BoardSnapshot = {
        boardId: board.id,
        nodes: JSON.parse(JSON.stringify(board.nodes)),
        edges: JSON.parse(JSON.stringify(board.edges)),
      };
      set((state) => ({
        past: [...state.past.slice(-29), snap],
        future: [],
      }));
    },

    undo: () => {
      const { past, future } = get();
      const board = get().getActiveBoard();
      const validPast = past.filter((s) => s.boardId === board.id);
      if (validPast.length === 0) return;

      const previous = validPast[validPast.length - 1];
      const currentSnap: BoardSnapshot = {
        boardId: board.id,
        nodes: JSON.parse(JSON.stringify(board.nodes)),
        edges: JSON.parse(JSON.stringify(board.edges)),
      };

      updateActiveBoard((b) => ({
        ...b,
        nodes: previous.nodes,
        edges: previous.edges,
      }));

      set({
        past: validPast.slice(0, -1),
        future: [currentSnap, ...future.slice(0, 29)],
        selectedNodeId: null,
        selectedEdgeId: null,
      });
    },

    redo: () => {
      const { past, future } = get();
      const board = get().getActiveBoard();
      const validFuture = future.filter((s) => s.boardId === board.id);
      if (validFuture.length === 0) return;

      const nextSnap = validFuture[0];
      const currentSnap: BoardSnapshot = {
        boardId: board.id,
        nodes: JSON.parse(JSON.stringify(board.nodes)),
        edges: JSON.parse(JSON.stringify(board.edges)),
      };

      updateActiveBoard((b) => ({
        ...b,
        nodes: nextSnap.nodes,
        edges: nextSnap.edges,
      }));

      set({
        past: [...past.slice(-29), currentSnap],
        future: validFuture.slice(1),
        selectedNodeId: null,
        selectedEdgeId: null,
      });
    },

    onNodesChange: (changes) => {
      updateActiveBoard((board) => {
        // 枠（group）の移動差分を記録し、リンクされた子ノードも同じだけリアルタイム追従移動する
        const groupDeltas = new Map<string, { dx: number; dy: number }>();
        const prevPosMap = new Map(
          board.nodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }])
        );

        let nextNodes = changes.applyTo(board.nodes);

        for (const ch of changes) {
          if (ch.type === 'position' && ch.position) {
            const orig = board.nodes.find((n) => n.id === ch.id);
            if (orig && orig.data.kind === 'group') {
              const prev = prevPosMap.get(ch.id);
              if (prev) {
                const dx = ch.position.x - prev.x;
                const dy = ch.position.y - prev.y;
                if (dx !== 0 || dy !== 0) {
                  groupDeltas.set(ch.id, { dx, dy });
                }
              }
            }
          }
        }

        if (groupDeltas.size > 0) {
          const directlyMovedIds = new Set<string>();
          for (const c of changes) {
            if (c.type === 'position' && c.position) {
              directlyMovedIds.add(c.id);
            }
          }
          nextNodes = nextNodes.map((n) => {
            if (n.data.kind === 'group') return n;
            const gid = n.data.linkedGroupId;
            if (!gid || directlyMovedIds.has(n.id)) return n;
            const delta = groupDeltas.get(gid);
            if (!delta) return n;
            return {
              ...n,
              position: {
                x: n.position.x + delta.dx,
                y: n.position.y + delta.dy,
              },
            };
          });
        }

        // リンク済みカードノードのドラッグ終了時に、親枠サイズを自動フィットして崩れを防止
        const droppedGroupIds = new Set<string>();
        for (const ch of changes) {
          if (ch.type === 'position' && ch.dragging === false) {
            const node = nextNodes.find((n) => n.id === ch.id);
            if (node && node.data.kind !== 'group' && node.data.linkedGroupId) {
              droppedGroupIds.add(node.data.linkedGroupId);
            }
          }
        }

        if (droppedGroupIds.size > 0) {
          const entityMap = new Map(
            get()
              .getActiveProject()
              .entities.map((e) => [e.id, e])
          );
          for (const gid of droppedGroupIds) {
            nextNodes = fitGroupsToLinkedNodes(nextNodes, entityMap, gid);
          }
        }

        return {
          ...board,
          nodes: nextNodes,
        };
      });
    },

    onEdgesChange: (changes) => {
      updateActiveBoard((board) => ({
        ...board,
        edges: changes.applyTo(board.edges),
      }));
    },

    onConnect: (connection) => {
      if (!connection.source || !connection.target) return;
      if (connection.source === connection.target) return;
      get().pushSnapshot();

      const relType = get().defaultRelationType;
      const edgeId = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newEdge: AppEcoEdge = {
        id: edgeId,
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? undefined,
        targetHandle: connection.targetHandle ?? undefined,
        type: 'relation',
        data: buildDefaultEdgeData(relType),
      };

      updateActiveBoard((board) => ({
        ...board,
        edges: [...board.edges, newEdge],
      }));
      set({ selectedEdgeId: edgeId, selectedNodeId: null });
    },

    onReconnect: (oldEdge, newConnection) => {
      get().pushSnapshot();
      updateActiveBoard((board) => ({
        ...board,
        edges: reconnectEdge(oldEdge, newConnection, board.edges),
      }));
    },

    addNodeWithNewEntity: (kind, position, entityOverrides = {}) => {
      get().pushSnapshot();
      const board = get().getActiveBoard();
      const cardCount = board.nodes.filter((n) => n.data.kind !== 'group').length;
      const pos = position ?? {
        x: 160 + (cardCount % 4) * 290,
        y: 110 + Math.floor(cardCount / 4) * 210,
      };
      const nodeId = `node_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

      if (kind === 'group') {
        const groupNode: AppEcoNode = {
          id: nodeId,
          type: 'groupFrame',
          position: position ?? { x: 60, y: 60 },
          style: { width: 640, height: 320 },
          zIndex: -10,
          data: {
            kind: 'group',
            title: entityOverrides.name ?? '新しい陣営・グループ枠',
            groupSubtitle: entityOverrides.tagline ?? '',
            affiliationTag: entityOverrides.affiliation ?? '',
            color: entityOverrides.color ?? 'sky',
            groupWidth: 640,
            groupHeight: 320,
          },
        };
        updateActiveBoard((b) => ({
          ...b,
          nodes: [groupNode, ...b.nodes],
        }));
        set({ selectedNodeId: nodeId, selectedEdgeId: null });
        return nodeId;
      }

      const entity = get().createEntity(kind, entityOverrides);
      const newNode: AppEcoNode = {
        id: nodeId,
        type: 'characterCard',
        position: pos,
        data: {
          kind,
          entityId: entity.id,
          statusNote: '',
        },
      };

      updateActiveBoard((b) => ({
        ...b,
        nodes: [...b.nodes, newNode],
      }));
      set({ selectedNodeId: nodeId, selectedEdgeId: null });
      return nodeId;
    },

    addConnectedCharacter: (parentNodeId, relationType, label = '') => {
      const board = get().getActiveBoard();
      const parent = board.nodes.find((n) => n.id === parentNodeId);
      if (!parent) return;

      const parentEntity = get().getEntityById(parent.data.entityId);
      const existingOutCount = board.edges.filter(
        (e) => e.source === parentNodeId || e.target === parentNodeId
      ).length;
      const angle = (existingOutCount * Math.PI) / 3;
      const dist = 340;
      const pos = {
        x: Math.round(parent.position.x + Math.cos(angle) * dist),
        y: Math.round(parent.position.y + Math.sin(angle) * dist),
      };

      const newNodeId = get().addNodeWithNewEntity('character', pos, {
        affiliation: parentEntity?.affiliation ?? '',
      });
      const edgeId = get().connectNodesDirect(parentNodeId, newNodeId, {
        relationType: relationType ?? get().defaultRelationType,
        label,
      });
      if (edgeId) {
        set({ selectedNodeId: newNodeId, selectedEdgeId: null });
      }
    },

    addGroupFrameBatch: ({ titles, orientation, color }) => {
      const cleanTitles = titles.map((t) => t.trim()).filter(Boolean);
      if (cleanTitles.length === 0) return;
      get().pushSnapshot();

      const width = orientation === 'horizontal' ? 820 : 420;
      const height = orientation === 'horizontal' ? 280 : 620;
      const gap = 36;

      const newGroups: AppEcoNode[] = cleanTitles.map((title, idx) => ({
        id: `grp_${Date.now()}_${idx}`,
        type: 'groupFrame',
        position:
          orientation === 'horizontal'
            ? { x: 40, y: 40 + idx * (height + gap) }
            : { x: 40 + idx * (width + gap), y: 40 },
        style: { width, height },
        zIndex: -10,
        data: {
          kind: 'group',
          title,
          affiliationTag: title,
          groupSubtitle: '',
          color,
          groupWidth: width,
          groupHeight: height,
        },
      }));

      updateActiveBoard((b) => ({
        ...b,
        nodes: [...newGroups, ...b.nodes],
      }));
    },

    duplicateNode: (nodeId) => {
      const board = get().getActiveBoard();
      const target = board.nodes.find((n) => n.id === nodeId);
      if (!target) return;

      if (target.data.kind === 'group') {
        get().pushSnapshot();
        const newId = `grp_${Date.now()}`;
        const copy: AppEcoNode = {
          ...target,
          id: newId,
          selected: false,
          position: { x: target.position.x + 40, y: target.position.y + 40 },
          data: {
            ...target.data,
            title: `${target.data.title || '枠'}（複製）`,
          },
        };
        updateActiveBoard((b) => ({ ...b, nodes: [copy, ...b.nodes] }));
        set({ selectedNodeId: newId, selectedEdgeId: null });
        return;
      }

      const origEntity = get().getEntityById(target.data.entityId);
      if (!origEntity) return;

      get().addNodeWithNewEntity(
        origEntity.kind,
        { x: target.position.x + 50, y: target.position.y + 50 },
        {
          ...origEntity,
          id: undefined,
          name: `${origEntity.name}（複製）`,
          customValues: { ...origEntity.customValues },
          tags: [...origEntity.tags],
        }
      );
    },

    updateNodeData: (nodeId, patch) => {
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n
        ),
      }));
    },

    setFocusNode: (nodeId, applyRadialLayout = false) => {
      get().pushSnapshot();
      const proj = get().getActiveProject();
      const entityMap = new Map(proj.entities.map((e) => [e.id, e]));

      updateActiveBoard((b) => {
        const target = b.nodes.find((n) => n.id === nodeId);
        const nextFocusVal = applyRadialLayout ? true : !target?.data.isFocus;
        let nextNodes: AppEcoNode[] = b.nodes.map((n) => ({
          ...n,
          data: {
            ...n.data,
            isFocus: n.id === nodeId ? nextFocusVal : false,
          },
        }));

        if (applyRadialLayout) {
          nextNodes = computeRadialEcoLayout(
            nextNodes,
            b.edges,
            entityMap,
            nodeId
          );
        }

        return {
          ...b,
          layoutMode: applyRadialLayout ? 'radial' : b.layoutMode,
          nodes: nextNodes,
        };
      });

      if (applyRadialLayout) {
        set({ selectedNodeId: nodeId, selectedEdgeId: null, pendingFitView: true });
      }
    },

    toggleNodeMinimized: (nodeId) => {
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, minimized: !n.data.minimized } }
            : n
        ),
      }));
    },

    setAllNodesMinimized: (minimized) => {
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          n.data.kind === 'group'
            ? n
            : { ...n, data: { ...n.data, minimized } }
        ),
      }));
    },

    updateGroupDimensions: (nodeId, width, height) => {
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                style: { ...n.style, width, height },
                data: { ...n.data, groupWidth: width, groupHeight: height },
              }
            : n
        ),
      }));
    },

    linkNodeToGroup: (nodeId, groupId) => {
      get().pushSnapshot();
      const entityMap = new Map(
        get()
          .getActiveProject()
          .entities.map((e) => [e.id, e])
      );
      updateActiveBoard((b) => {
        const prevNode = b.nodes.find((n) => n.id === nodeId);
        const prevGroupId = prevNode?.data.linkedGroupId;
        let nextNodes = b.nodes.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, linkedGroupId: groupId || undefined } }
            : n
        );
        if (groupId) {
          nextNodes = fitGroupsToLinkedNodes(nextNodes, entityMap, groupId);
        }
        if (prevGroupId && prevGroupId !== groupId) {
          nextNodes = fitGroupsToLinkedNodes(nextNodes, entityMap, prevGroupId);
        }
        return { ...b, nodes: nextNodes };
      });
    },

    autoLinkGroupByAffiliation: (groupId) => {
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const groupNode = board.nodes.find(
        (n) => n.id === groupId && n.data.kind === 'group'
      );
      if (!groupNode) return 0;

      const keyword = (
        groupNode.data.affiliationTag?.trim() ||
        groupNode.data.title?.trim() ||
        ''
      ).toLowerCase();
      if (!keyword) return 0;

      const entityMap = new Map(proj.entities.map((e) => [e.id, e]));
      let linkedCount = 0;

      get().pushSnapshot();
      updateActiveBoard((b) => {
        let nextNodes = b.nodes.map((n) => {
          if (n.data.kind === 'group') return n;
          const ent = n.data.entityId ? entityMap.get(n.data.entityId) : undefined;
          const aff = (ent?.affiliation ?? '').trim().toLowerCase();
          if (aff && (aff === keyword || aff.includes(keyword) || keyword.includes(aff))) {
            linkedCount += 1;
            return { ...n, data: { ...n.data, linkedGroupId: groupId } };
          }
          return n;
        });
        nextNodes = fitGroupsToLinkedNodes(nextNodes, entityMap, groupId);
        return { ...b, nodes: nextNodes };
      });
      return linkedCount;
    },

    captureNodesInsideGroup: (groupId) => {
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const groupNode = board.nodes.find(
        (n) => n.id === groupId && n.data.kind === 'group'
      );
      if (!groupNode) return 0;

      const entityMap = new Map(proj.entities.map((e) => [e.id, e]));
      const gDim = getEcoNodeDimensions(groupNode, entityMap);
      const gx1 = groupNode.position.x;
      const gy1 = groupNode.position.y;
      const gx2 = gx1 + gDim.width;
      const gy2 = gy1 + gDim.height;

      let captured = 0;
      get().pushSnapshot();
      updateActiveBoard((b) => {
        let nextNodes = b.nodes.map((n) => {
          if (n.data.kind === 'group') return n;
          const dim = getEcoNodeDimensions(n, entityMap);
          const cx = n.position.x + dim.width / 2;
          const cy = n.position.y + dim.height / 2;
          if (cx >= gx1 && cx <= gx2 && cy >= gy1 && cy <= gy2) {
            captured += 1;
            return { ...n, data: { ...n.data, linkedGroupId: groupId } };
          }
          return n;
        });
        nextNodes = fitGroupsToLinkedNodes(nextNodes, entityMap, groupId);
        return { ...b, nodes: nextNodes };
      });
      return captured;
    },

    fitGroupToMembers: (groupId) => {
      const entityMap = new Map(
        get()
          .getActiveProject()
          .entities.map((e) => [e.id, e])
      );
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        nodes: fitGroupsToLinkedNodes(b.nodes, entityMap, groupId),
      }));
    },

    deleteNode: (nodeId) => {
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes
          .filter((n) => n.id !== nodeId)
          .map((n) =>
            n.data.linkedGroupId === nodeId
              ? { ...n, data: { ...n.data, linkedGroupId: undefined } }
              : n
          ),
        edges: b.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      }));
      set((state) => ({
        selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
        connectSourceNodeId:
          state.connectSourceNodeId === nodeId ? null : state.connectSourceNodeId,
      }));
    },

    updateEdgeData: (edgeId, patch) => {
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.map((e) => {
          if (e.id !== edgeId) return e;
          const prevData = e.data ?? buildDefaultEdgeData();
          let nextData: EcoEdgeData = { ...prevData, ...patch };
          // relationType 変更時は色・破線・ギザギザのデフォルトも自動適用（明示指定がない場合）
          if (patch.relationType && patch.relationType !== prevData.relationType) {
            const meta = RELATION_TYPE_META[patch.relationType];
            nextData = {
              ...nextData,
              color: patch.color ?? meta.defaultColor,
              dashed: patch.dashed ?? meta.defaultDashed,
              zigzag: patch.zigzag ?? meta.defaultZigzag,
              strength: patch.strength ?? meta.defaultStrength,
            };
          }
          return {
            ...e,
            animated: nextData.animated,
            data: nextData,
          };
        }),
      }));
    },

    swapEdgeDirection: (edgeId) => {
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.map((e) => {
          if (e.id !== edgeId) return e;
          const d = e.data ?? buildDefaultEdgeData();
          return {
            ...e,
            source: e.target,
            target: e.source,
            sourceHandle: e.targetHandle,
            targetHandle: e.sourceHandle,
            data:
              d.direction === 'asymmetric'
                ? {
                    ...d,
                    label: d.reverseLabel ?? '',
                    reverseLabel: d.label ?? '',
                  }
                : d,
          };
        }),
      }));
    },

    deleteEdge: (edgeId) => {
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.filter((e) => e.id !== edgeId),
      }));
      set((state) => ({
        selectedEdgeId: state.selectedEdgeId === edgeId ? null : state.selectedEdgeId,
      }));
    },

    autoLayoutActiveBoard: (mode) => {
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const entityMap = new Map(proj.entities.map((e) => [e.id, e]));
      get().pushSnapshot();

      let nextNodes: AppEcoNode[];
      if (mode === 'radial') {
        nextNodes = computeRadialEcoLayout(
          board.nodes,
          board.edges,
          entityMap,
          get().selectedNodeId
        );
      } else if (mode === 'circle') {
        nextNodes = computeCircleEcoLayout(board.nodes, board.edges, entityMap);
      } else if (mode === 'genogram') {
        nextNodes = computeGenogramLayout(board.nodes, board.edges, entityMap);
      } else {
        nextNodes = computeAffiliationGridLayout(
          board.nodes,
          board.edges,
          entityMap
        );
      }

      updateActiveBoard((b) => ({
        ...b,
        layoutMode: mode,
        nodes: nextNodes,
      }));
      set({ pendingFitView: true });
    },

    resolveOverlapsActiveBoard: () => {
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const entityMap = new Map(proj.entities.map((e) => [e.id, e]));
      get().pushSnapshot();
      const nextNodes = resolveEcoNodeOverlaps(
        board.nodes,
        board.edges,
        entityMap,
        DEFAULT_OVERLAP_PADDING,
        {
          layoutMode: board.layoutMode ?? 'free',
          focusNodeId: get().selectedNodeId,
        }
      );
      updateActiveBoard((b) => ({ ...b, nodes: nextNodes }));
      set({ pendingFitView: true });
    },
  };
});
