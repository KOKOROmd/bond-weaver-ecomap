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
  buildAffiliationsPatch,
  buildLinkedGroupPatch,
  getEntityAffiliations,
  getNodeLinkedGroupIds,
} from '../utils/affiliations';
import {
  computeAffiliationGridLayout,
  computeCircleEcoLayout,
  computeForceEcoLayout,
  computeGenogramLayout,
  computeRadialEcoLayout,
  DEFAULT_OVERLAP_PADDING,
  fitGroupsToLinkedNodes,
  getEcoNodeDimensions,
  resolveEcoNodeOverlaps,
} from '../utils/autoLayout';
import type { ParsedQuickImport } from '../utils/formats';

const STORAGE_KEY = 'bondweaver_projects_v1';
const ACTIVE_PROJECT_KEY = 'bondweaver_active_project_id_v1';
const UI_THEME_KEY = 'bondweaver_ui_theme_v1';
const SKETCH_STYLE_KEY = 'bondweaver_sketch_style_v1';

interface BoardSnapshot {
  boardId: string;
  nodes: AppEcoNode[];
  edges: AppEcoEdge[];
  entities: EntityProfile[];
}

export type MultiAlignMode =
  | 'left'
  | 'centerX'
  | 'right'
  | 'top'
  | 'centerY'
  | 'bottom'
  | 'distributeH'
  | 'distributeV';

interface StoredState {
  projects: EcoMapProject[];
  activeProjectId: string;
  uiTheme: UiThemeMode;
  sketchStyle: boolean;
}

function loadInitialState(): StoredState {
  let uiTheme: UiThemeMode = 'dark';
  let sketchStyle = false;
  try {
    const savedTheme = localStorage.getItem(UI_THEME_KEY) as UiThemeMode | null;
    if (savedTheme === 'light' || savedTheme === 'paper' || savedTheme === 'dark') {
      uiTheme = savedTheme;
    }
    sketchStyle = localStorage.getItem(SKETCH_STYLE_KEY) === 'true';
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
        return { projects: parsed, activeProjectId: validActive, uiTheme, sketchStyle };
      }
    }
  } catch (e) {
    console.warn('Failed to parse saved ecomap projects:', e);
  }

  const sample = createSampleEcoProject();
  return { projects: [sample], activeProjectId: sample.id, uiTheme, sketchStyle };
}

function persistProjects(
  projects: EcoMapProject[],
  activeProjectId: string
): string | null {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
    return null;
  } catch (e) {
    console.warn('Failed to save ecomap projects:', e);
    return '保存できていません（ブラウザの保存容量上限に達した可能性があります）。JSONで書き出してください。';
  }
}

/**
 * 指定座標（主に現在の画面中央）付近で、既存カードノードと重ならない空き位置を探す
 */
function findOpenPositionNear(
  nodes: AppEcoNode[],
  center: { x: number; y: number } | null
): { x: number; y: number } {
  const cardNodes = nodes.filter((n) => n.data.kind !== 'group');
  const baseX = center ? Math.round(center.x - 135) : 160;
  const baseY = center ? Math.round(center.y - 80) : 110;

  const isOccupied = (x: number, y: number) =>
    cardNodes.some(
      (n) => Math.abs(n.position.x - x) < 250 && Math.abs(n.position.y - y) < 155
    );

  if (!isOccupied(baseX, baseY)) {
    return { x: baseX, y: baseY };
  }

  // 螺旋状に空き位置を探索
  const stepX = 300;
  const stepY = 200;
  for (let ring = 1; ring <= 8; ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
        const cx = baseX + dx * stepX;
        const cy = baseY + dy * stepY;
        if (!isOccupied(cx, cy)) {
          return { x: cx, y: cy };
        }
      }
    }
  }

  return {
    x: baseX + ((cardNodes.length % 5) - 2) * 60,
    y: baseY + Math.floor(cardNodes.length / 5) * 60,
  };
}

export interface EcoMapStoreState {
  projects: EcoMapProject[];
  activeProjectId: string;
  uiTheme: UiThemeMode;

  // Selection, Connect Mode & Navigation
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  hoveredNodeId: string | null;
  hoveredEdgeId: string | null;
  focusHighlightEnabled: boolean;
  selectionMode: boolean;
  connectMode: boolean;
  connectSourceNodeId: string | null;
  defaultRelationType: RelationType;
  pendingFocusNodeId: string | null;
  pendingFocusEdgeId: string | null;
  pendingFitView: boolean;
  boardHistory: string[];
  viewportCenter: { x: number; y: number } | null;
  storageError: string | null;
  isExporting: boolean;
  isCompactZoom: boolean;

  // Undo / Redo (現在のボード単位)
  past: BoardSnapshot[];
  future: BoardSnapshot[];

  // Search & Filter & Analysis Views
  searchQuery: string;
  filterAffiliation: string;
  filterKind: EcoNodeKind | '';
  filterRelationType: RelationType | '';
  filterMinStrength: number;
  focusHopDepth: 1 | 2;
  sketchStyle: boolean;
  diffCompareBoardId: string | null;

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
  setSelectedEdgeId: (id: string | null, focusOnCanvas?: boolean) => void;
  setHoveredNodeId: (id: string | null) => void;
  setHoveredEdgeId: (id: string | null) => void;
  setFocusHighlightEnabled: (enabled: boolean) => void;
  setSelectionMode: (enabled: boolean) => void;
  selectAllNodesOnActiveBoard: () => void;
  clearSelection: () => void;
  setConnectMode: (enabled: boolean) => void;
  setDefaultRelationType: (type: RelationType) => void;
  setViewportCenter: (pos: { x: number; y: number }) => void;
  clearStorageError: () => void;
  setIsExporting: (exporting: boolean) => void;
  setIsCompactZoom: (compact: boolean) => void;
  clearPendingFocusEdge: () => void;
  requestFocusNode: (nodeId: string) => void;
  requestFocusEdge: (edgeId: string) => void;
  startConnectFromNode: (nodeId: string) => void;
  handleConnectClickOnNode: (targetNodeId: string) => void;
  connectNodesDirect: (
    sourceId: string,
    targetId: string,
    options?: Partial<EcoEdgeData>
  ) => string | null;
  disconnectBetweenNodes: (nodeA: string, nodeB: string) => void;
  disconnectAllNodeEdges: (nodeId: string) => void;

  // Filter & Views
  setSearchQuery: (q: string) => void;
  setFilterAffiliation: (aff: string) => void;
  setFilterKind: (kind: EcoNodeKind | '') => void;
  setFilterRelationType: (rt: RelationType | '') => void;
  setFilterMinStrength: (minStrength: number) => void;
  setFocusHopDepth: (depth: 1 | 2) => void;
  setSketchStyle: (enabled: boolean) => void;
  setDiffCompareBoardId: (boardId: string | null) => void;

  // History
  pushSnapshot: (coalesceKey?: string) => void;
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
  addFamilyRelative: (
    sourceNodeId: string,
    relation: 'parent' | 'spouse' | 'child'
  ) => string | null;
  toggleGroupCollapsed: (groupNodeId: string) => void;
  importParsedQuickData: (
    parsed: ParsedQuickImport,
    options?: {
      autoLayout?: 'force' | 'genogram' | 'affiliation' | 'none';
      createAffiliationGroups?: boolean;
    }
  ) => { addedNodes: number; addedEdges: number };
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
  toggleNodeGroupLink: (
    nodeId: string,
    groupId: string,
    forceLinked?: boolean
  ) => void;
  setNodeLinkedGroups: (nodeId: string, groupIds: string[]) => void;
  autoLinkGroupByAffiliation: (groupId: string) => number;
  captureNodesInsideGroup: (groupId: string) => number;
  fitGroupToMembers: (groupId?: string) => void;
  deleteNode: (nodeId: string) => void;
  updateEdgeData: (edgeId: string, patch: Partial<EcoEdgeData>) => void;
  swapEdgeDirection: (edgeId: string) => void;
  deleteEdge: (edgeId: string) => void;

  // Auto layouts & Multi-select batch actions
  autoLayoutActiveBoard: (
    mode: 'radial' | 'circle' | 'affiliation' | 'genogram' | 'force'
  ) => void;
  resolveOverlapsActiveBoard: () => void;
  alignSelectedNodes: (nodeIds: string[], mode: MultiAlignMode) => void;
  groupSelectedNodes: (nodeIds: string[]) => void;
  updateMultipleNodesColor: (nodeIds: string[], color: AccentColor) => void;
  updateMultipleNodesEntityPatch: (
    nodeIds: string[],
    patch: Partial<
      Pick<
        EntityProfile,
        | 'kind'
        | 'role'
        | 'color'
        | 'ageOrSpec'
        | 'genderOrType'
        | 'genogramGender'
        | 'isDeceased'
        | 'generation'
      >
    >
  ) => void;
  updateMultipleNodesAffiliations: (
    nodeIds: string[],
    mode: 'add' | 'replace' | 'clear',
    affiliation?: string
  ) => void;
  updateMultipleNodesTags: (
    nodeIds: string[],
    mode: 'add' | 'remove' | 'clear',
    tag?: string
  ) => void;
  updateMultipleNodesDataPatch: (
    nodeIds: string[],
    patch: Partial<
      Pick<EcoNodeData, 'minimized' | 'isKeyPerson' | 'statusNote' | 'linkedBoardId'>
    >
  ) => void;
  updateMultipleNodesGroupLink: (
    nodeIds: string[],
    groupId: string,
    linked: boolean
  ) => void;
  updateMultipleNodesCustomField: (
    nodeIds: string[],
    fieldId: string,
    value: string | number | boolean
  ) => void;
  updateMultipleEdgesData: (
    edgeIds: string[],
    patch: Partial<EcoEdgeData>
  ) => void;
  deleteMultipleEdges: (edgeIds: string[]) => void;
  setMultipleNodesMinimized: (nodeIds: string[], minimized: boolean) => void;
  deleteMultipleNodes: (nodeIds: string[]) => void;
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
  let lastSnapshotKey: string | null = null;
  let lastSnapshotTime = 0;

  const updateActiveProject = (
    updater: (proj: EcoMapProject) => EcoMapProject
  ) => {
    set((state) => {
      const nextProjects = state.projects.map((p) =>
        p.id === state.activeProjectId
          ? { ...updater(p), updatedAt: new Date().toISOString() }
          : p
      );
      const err = persistProjects(nextProjects, state.activeProjectId);
      return { projects: nextProjects, storageError: err };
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
    sketchStyle: initial.sketchStyle,
    filterRelationType: '',
    filterMinStrength: 1,
    focusHopDepth: 1,
    diffCompareBoardId: null,
    selectedNodeId: null,
    selectedEdgeId: null,
    hoveredNodeId: null,
    hoveredEdgeId: null,
    focusHighlightEnabled: true,
    selectionMode: false,
    connectMode: false,
    connectSourceNodeId: null,
    defaultRelationType: 'trust',
    pendingFocusNodeId: null,
    pendingFocusEdgeId: null,
    pendingFitView: false,
    boardHistory: [],
    viewportCenter: null,
    storageError: null,
    isExporting: false,
    isCompactZoom: false,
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
      const affPatch = Array.isArray(overrides.affiliations)
        ? buildAffiliationsPatch(overrides.affiliations)
        : buildAffiliationsPatch(
            overrides.affiliation ? [overrides.affiliation] : []
          );
      const entity: EntityProfile = {
        id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        name: overrides.name ?? `新しい${meta.shortLabel}`,
        ruby: overrides.ruby ?? '',
        avatarDataUrl: overrides.avatarDataUrl,
        avatarEmoji: overrides.avatarEmoji ?? emojiDefaults[kind],
        role: overrides.role ?? '',
        affiliation: affPatch.affiliation,
        affiliations: affPatch.affiliations,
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
      const keys = Object.keys(patch).sort().join(',');
      get().pushSnapshot(`entity:${entityId}:${keys}`);
      const now = new Date().toISOString();
      let normalizedPatch: Partial<EntityProfile> = patch;
      if (Array.isArray(patch.affiliations)) {
        normalizedPatch = {
          ...patch,
          ...buildAffiliationsPatch(patch.affiliations),
        };
      } else if (patch.affiliation !== undefined) {
        normalizedPatch = {
          ...patch,
          ...buildAffiliationsPatch(
            patch.affiliation.trim() ? [patch.affiliation.trim()] : []
          ),
        };
      }
      updateActiveProject((proj) => ({
        ...proj,
        entities: proj.entities.map((e) =>
          e.id === entityId ? { ...e, ...normalizedPatch, updatedAt: now } : e
        ),
      }));
    },

    deleteEntity: (entityId) => {
      get().pushSnapshot();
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
      const pos =
        position ?? findOpenPositionNear(board.nodes, get().viewportCenter);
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
        // 明示座標（D&D）や現在画面内への配置時は不要な視点移動をしない
        pendingFocusNodeId: position ? null : get().viewportCenter ? null : nodeId,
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
    setSelectedEdgeId: (id, focusOnCanvas = false) =>
      set({
        selectedEdgeId: id,
        selectedNodeId: id ? null : get().selectedNodeId,
        pendingFocusEdgeId: focusOnCanvas && id ? id : get().pendingFocusEdgeId,
      }),
    setHoveredNodeId: (id) => set({ hoveredNodeId: id }),
    setHoveredEdgeId: (id) => set({ hoveredEdgeId: id }),
    setFocusHighlightEnabled: (enabled) => set({ focusHighlightEnabled: enabled }),
    setViewportCenter: (pos) => set({ viewportCenter: pos }),
    clearStorageError: () => set({ storageError: null }),
    setIsExporting: (exporting) => set({ isExporting: exporting }),
    setIsCompactZoom: (compact) => set({ isCompactZoom: compact }),
    clearPendingFocusEdge: () => set({ pendingFocusEdgeId: null }),
    requestFocusNode: (nodeId) =>
      set({ selectedNodeId: nodeId, selectedEdgeId: null, pendingFocusNodeId: nodeId }),
    requestFocusEdge: (edgeId) =>
      set({ selectedEdgeId: edgeId, selectedNodeId: null, pendingFocusEdgeId: edgeId }),

    setConnectMode: (enabled) =>
      set({
        connectMode: enabled,
        selectionMode: enabled ? false : get().selectionMode,
        connectSourceNodeId: enabled ? get().selectedNodeId : null,
      }),

    setSelectionMode: (enabled) =>
      set((state) => ({
        selectionMode: enabled,
        connectMode: enabled ? false : state.connectMode,
        connectSourceNodeId: enabled ? null : state.connectSourceNodeId,
      })),

    selectAllNodesOnActiveBoard: () => {
      const board = get().getActiveBoard();
      const collapsedGroupIds = new Set(
        board.nodes
          .filter((n) => n.data.kind === 'group' && n.data.groupCollapsed)
          .map((n) => n.id)
      );
      const selectableIds = new Set<string>();
      for (const n of board.nodes) {
        if (n.data.kind === 'group') continue;
        const gids = getNodeLinkedGroupIds(n.data);
        if (gids.some((gid) => collapsedGroupIds.has(gid))) continue;
        selectableIds.add(n.id);
      }
      if (selectableIds.size === 0) return;

      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => ({
          ...n,
          selected: selectableIds.has(n.id),
        })),
        edges: b.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
      }));
      const onlyOne = selectableIds.size === 1 ? Array.from(selectableIds)[0] : null;
      set({ selectedNodeId: onlyOne, selectedEdgeId: null });
    },

    clearSelection: () => {
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
        edges: b.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
      }));
      set({ selectedNodeId: null, selectedEdgeId: null });
    },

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

    pushSnapshot: (coalesceKey) => {
      const now = Date.now();
      if (
        coalesceKey &&
        coalesceKey === lastSnapshotKey &&
        now - lastSnapshotTime < 2000
      ) {
        lastSnapshotTime = now;
        return;
      }
      lastSnapshotKey = coalesceKey ?? null;
      lastSnapshotTime = now;

      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const snap: BoardSnapshot = {
        boardId: board.id,
        nodes: JSON.parse(JSON.stringify(board.nodes)),
        edges: JSON.parse(JSON.stringify(board.edges)),
        entities: JSON.parse(JSON.stringify(proj.entities)),
      };
      set((state) => ({
        past: [...state.past.slice(-29), snap],
        future: [],
      }));
    },

    undo: () => {
      const { past, future } = get();
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const validPast = past.filter((s) => s.boardId === board.id);
      if (validPast.length === 0) return;

      lastSnapshotKey = null;
      const previous = validPast[validPast.length - 1];
      const currentSnap: BoardSnapshot = {
        boardId: board.id,
        nodes: JSON.parse(JSON.stringify(board.nodes)),
        edges: JSON.parse(JSON.stringify(board.edges)),
        entities: JSON.parse(JSON.stringify(proj.entities)),
      };

      updateActiveProject((p) => ({
        ...p,
        entities: previous.entities,
        boards: p.boards.map((b) =>
          b.id === board.id
            ? {
                ...b,
                nodes: previous.nodes,
                edges: previous.edges,
                updatedAt: new Date().toISOString(),
              }
            : b
        ),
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
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const validFuture = future.filter((s) => s.boardId === board.id);
      if (validFuture.length === 0) return;

      lastSnapshotKey = null;
      const nextSnap = validFuture[0];
      const currentSnap: BoardSnapshot = {
        boardId: board.id,
        nodes: JSON.parse(JSON.stringify(board.nodes)),
        edges: JSON.parse(JSON.stringify(board.edges)),
        entities: JSON.parse(JSON.stringify(proj.entities)),
      };

      updateActiveProject((p) => ({
        ...p,
        entities: nextSnap.entities,
        boards: p.boards.map((b) =>
          b.id === board.id
            ? {
                ...b,
                nodes: nextSnap.nodes,
                edges: nextSnap.edges,
                updatedAt: new Date().toISOString(),
              }
            : b
        ),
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
            if (directlyMovedIds.has(n.id)) return n;
            const gids = getNodeLinkedGroupIds(n.data);
            if (gids.length === 0) return n;
            const matchedGid = gids.find((gid) => groupDeltas.has(gid));
            if (!matchedGid) return n;
            const delta = groupDeltas.get(matchedGid)!;
            return {
              ...n,
              position: {
                x: n.position.x + delta.dx,
                y: n.position.y + delta.dy,
              },
            };
          });
        }

        // リンク済みカードノードや枠のドラッグ終了時に、関連する親枠サイズを自動フィットして崩れを防止
        const droppedGroupIds = new Set<string>();
        for (const ch of changes) {
          if (ch.type === 'position' && ch.dragging === false) {
            const node = nextNodes.find((n) => n.id === ch.id);
            if (!node) continue;
            if (node.data.kind === 'group') {
              // 動かした枠に属するノードが他枠にも兼任所属している場合、他枠もフィットさせる
              for (const member of nextNodes) {
                if (member.data.kind === 'group') continue;
                const gids = getNodeLinkedGroupIds(member.data);
                if (gids.includes(node.id)) {
                  for (const otherGid of gids) {
                    if (otherGid !== node.id) droppedGroupIds.add(otherGid);
                  }
                }
              }
            } else {
              for (const gid of getNodeLinkedGroupIds(node.data)) {
                droppedGroupIds.add(gid);
              }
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
        edges: reconnectEdge(oldEdge, newConnection, board.edges).map((e) =>
          e.id === oldEdge.id
            ? { ...e, sourceHandle: undefined, targetHandle: undefined }
            : e
        ),
      }));
    },

    addNodeWithNewEntity: (kind, position, entityOverrides = {}) => {
      get().pushSnapshot();
      const board = get().getActiveBoard();
      const pos =
        position ?? findOpenPositionNear(board.nodes, get().viewportCenter);
      const nodeId = `node_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

      if (kind === 'group') {
        const vpCenter = get().viewportCenter;
        const groupPos = position ?? (
          vpCenter
            ? { x: Math.round(vpCenter.x - 320), y: Math.round(vpCenter.y - 160) }
            : { x: 60, y: 60 }
        );
        const groupNode: AppEcoNode = {
          id: nodeId,
          type: 'groupFrame',
          position: groupPos,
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

      // 1操作＝1履歴にするため、ここで1回だけスナップショットを積む
      get().pushSnapshot();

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

      const entity = get().createEntity('character', {
        affiliation: parentEntity?.affiliation ?? '',
        affiliations: getEntityAffiliations(parentEntity),
      });
      const newNodeId = `node_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const newNode: AppEcoNode = {
        id: newNodeId,
        type: 'characterCard',
        position: pos,
        data: {
          kind: 'character',
          entityId: entity.id,
          statusNote: '',
        },
      };
      const relType = relationType ?? get().defaultRelationType;
      const edgeId = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newEdge: AppEcoEdge = {
        id: edgeId,
        source: parentNodeId,
        target: newNodeId,
        type: 'relation',
        data: buildDefaultEdgeData(relType, { label }),
      };

      updateActiveBoard((b) => ({
        ...b,
        nodes: [...b.nodes, newNode],
        edges: [...b.edges, newEdge],
      }));
      set({ selectedNodeId: newNodeId, selectedEdgeId: null });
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
      const keys = Object.keys(patch).sort().join(',');
      get().pushSnapshot(`node:${nodeId}:${keys}`);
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
      get().setNodeLinkedGroups(nodeId, groupId ? [groupId] : []);
    },

    toggleNodeGroupLink: (nodeId, groupId, forceLinked) => {
      const board = get().getActiveBoard();
      const targetNode = board.nodes.find((n) => n.id === nodeId);
      if (!targetNode || targetNode.data.kind === 'group') return;

      const current = getNodeLinkedGroupIds(targetNode.data);
      const isLinked = current.includes(groupId);
      const shouldLink = forceLinked !== undefined ? forceLinked : !isLinked;
      if (shouldLink === isLinked) return;

      const nextGroupIds = shouldLink
        ? [...current, groupId]
        : current.filter((id) => id !== groupId);
      get().setNodeLinkedGroups(nodeId, nextGroupIds);
    },

    setNodeLinkedGroups: (nodeId, groupIds) => {
      get().pushSnapshot();
      const entityMap = new Map(
        get()
          .getActiveProject()
          .entities.map((e) => [e.id, e])
      );
      updateActiveBoard((b) => {
        const prevNode = b.nodes.find((n) => n.id === nodeId);
        const prevGroupIds = getNodeLinkedGroupIds(prevNode?.data);
        const patch = buildLinkedGroupPatch(groupIds);
        const nextGroupIds = patch.linkedGroupIds ?? [];

        let nextNodes = b.nodes.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, ...patch } }
            : n
        );
        const affectedGroupIds = new Set([...prevGroupIds, ...nextGroupIds]);
        for (const gid of affectedGroupIds) {
          nextNodes = fitGroupsToLinkedNodes(nextNodes, entityMap, gid);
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
          const affs = getEntityAffiliations(ent).map((a) => a.toLowerCase());
          const matched = affs.some(
            (aff) => aff === keyword || aff.includes(keyword) || keyword.includes(aff)
          );
          if (matched) {
            linkedCount += 1;
            const currentIds = getNodeLinkedGroupIds(n.data);
            if (currentIds.includes(groupId)) return n;
            return {
              ...n,
              data: {
                ...n.data,
                ...buildLinkedGroupPatch([...currentIds, groupId]),
              },
            };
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
            const currentIds = getNodeLinkedGroupIds(n.data);
            if (currentIds.includes(groupId)) return n;
            return {
              ...n,
              data: {
                ...n.data,
                ...buildLinkedGroupPatch([...currentIds, groupId]),
              },
            };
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
          .map((n) => {
            const gids = getNodeLinkedGroupIds(n.data);
            if (!gids.includes(nodeId)) return n;
            const remaining = gids.filter((id) => id !== nodeId);
            return {
              ...n,
              data: {
                ...n.data,
                ...buildLinkedGroupPatch(remaining),
              },
            };
          }),
        edges: b.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      }));
      set((state) => ({
        selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
        connectSourceNodeId:
          state.connectSourceNodeId === nodeId ? null : state.connectSourceNodeId,
      }));
    },

    updateEdgeData: (edgeId, patch) => {
      const keys = Object.keys(patch).sort().join(',');
      get().pushSnapshot(`edge:${edgeId}:${keys}`);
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
      } else if (mode === 'force') {
        nextNodes = computeForceEcoLayout(board.nodes, board.edges, entityMap);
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

    alignSelectedNodes: (nodeIds, mode) => {
      if (nodeIds.length < 2) return;
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const entityMap = new Map(proj.entities.map((e) => [e.id, e]));
      const idSet = new Set(nodeIds);
      const targets = board.nodes.filter(
        (n) => idSet.has(n.id) && n.data.kind !== 'group'
      );
      if (targets.length < 2) return;

      get().pushSnapshot();
      const boxes = targets.map((n) => {
        const dim = getEcoNodeDimensions(n, entityMap);
        return {
          id: n.id,
          x: n.position.x,
          y: n.position.y,
          w: dim.width,
          h: dim.height,
        };
      });

      const posMap = new Map<string, { x: number; y: number }>();
      const minX = Math.min(...boxes.map((b) => b.x));
      const maxX = Math.max(...boxes.map((b) => b.x + b.w));
      const minY = Math.min(...boxes.map((b) => b.y));
      const maxY = Math.max(...boxes.map((b) => b.y + b.h));
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;

      if (mode === 'left') {
        boxes.forEach((b) => posMap.set(b.id, { x: Math.round(minX), y: b.y }));
      } else if (mode === 'right') {
        boxes.forEach((b) => posMap.set(b.id, { x: Math.round(maxX - b.w), y: b.y }));
      } else if (mode === 'centerX') {
        boxes.forEach((b) => posMap.set(b.id, { x: Math.round(midX - b.w / 2), y: b.y }));
      } else if (mode === 'top') {
        boxes.forEach((b) => posMap.set(b.id, { x: b.x, y: Math.round(minY) }));
      } else if (mode === 'bottom') {
        boxes.forEach((b) => posMap.set(b.id, { x: b.x, y: Math.round(maxY - b.h) }));
      } else if (mode === 'centerY') {
        boxes.forEach((b) => posMap.set(b.id, { x: b.x, y: Math.round(midY - b.h / 2) }));
      } else if (mode === 'distributeH') {
        const sorted = [...boxes].sort((a, b) => a.x - b.x);
        const totalW = sorted.reduce((acc, b) => acc + b.w, 0);
        const span = Math.max(totalW + (sorted.length - 1) * 36, maxX - minX);
        const gap = (span - totalW) / (sorted.length - 1);
        let cursor = sorted[0].x;
        sorted.forEach((b) => {
          posMap.set(b.id, { x: Math.round(cursor), y: b.y });
          cursor += b.w + gap;
        });
      } else if (mode === 'distributeV') {
        const sorted = [...boxes].sort((a, b) => a.y - b.y);
        const totalH = sorted.reduce((acc, b) => acc + b.h, 0);
        const span = Math.max(totalH + (sorted.length - 1) * 36, maxY - minY);
        const gap = (span - totalH) / (sorted.length - 1);
        let cursor = sorted[0].y;
        sorted.forEach((b) => {
          posMap.set(b.id, { x: b.x, y: Math.round(cursor) });
          cursor += b.h + gap;
        });
      }

      updateActiveBoard((b) => {
        let nextNodes = b.nodes.map((n) => {
          const np = posMap.get(n.id);
          return np ? { ...n, position: np } : n;
        });
        nextNodes = fitGroupsToLinkedNodes(nextNodes, entityMap);
        return { ...b, nodes: nextNodes };
      });
    },

    groupSelectedNodes: (nodeIds) => {
      if (nodeIds.length < 1) return;
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const entityMap = new Map(proj.entities.map((e) => [e.id, e]));
      const idSet = new Set(nodeIds);
      const targets = board.nodes.filter(
        (n) => idSet.has(n.id) && n.data.kind !== 'group'
      );
      if (targets.length === 0) return;

      get().pushSnapshot();
      const groupId = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const groupNode: AppEcoNode = {
        id: groupId,
        type: 'groupFrame',
        position: { x: targets[0].position.x - 32, y: targets[0].position.y - 72 },
        style: { width: 420, height: 280 },
        zIndex: -10,
        data: {
          kind: 'group',
          title: '新しいグループ枠',
          groupSubtitle: '',
          affiliationTag: '',
          color: 'sky',
          groupWidth: 420,
          groupHeight: 280,
        },
      };

      updateActiveBoard((b) => {
        const withGroup: AppEcoNode[] = [
          groupNode,
          ...b.nodes.map((n) =>
            idSet.has(n.id) && n.data.kind !== 'group'
              ? { ...n, data: { ...n.data, linkedGroupId: groupId } }
              : n
          ),
        ];
        const fitted = fitGroupsToLinkedNodes(withGroup, entityMap, groupId);
        return { ...b, nodes: fitted };
      });
      set({ selectedNodeId: groupId, selectedEdgeId: null });
    },

    updateMultipleNodesColor: (nodeIds, color) => {
      if (nodeIds.length === 0) return;
      const board = get().getActiveBoard();
      const idSet = new Set(nodeIds);
      const entityIds = new Set<string>();
      board.nodes.forEach((n) => {
        if (idSet.has(n.id) && n.data.entityId) {
          entityIds.add(n.data.entityId);
        }
      });

      get().pushSnapshot();
      const now = new Date().toISOString();
      updateActiveProject((p) => ({
        ...p,
        entities: p.entities.map((e) =>
          entityIds.has(e.id) ? { ...e, color, updatedAt: now } : e
        ),
        boards: p.boards.map((b) =>
          b.id === p.activeBoardId
            ? {
                ...b,
                nodes: b.nodes.map((n) =>
                  idSet.has(n.id)
                    ? { ...n, data: { ...n.data, color } }
                    : n
                ),
                updatedAt: now,
              }
            : b
        ),
      }));
    },

    updateMultipleNodesEntityPatch: (nodeIds, patch) => {
      if (nodeIds.length === 0) return;
      const board = get().getActiveBoard();
      const idSet = new Set(nodeIds);
      const entityIds = new Set<string>();
      board.nodes.forEach((n) => {
        if (idSet.has(n.id) && n.data.kind !== 'group' && n.data.entityId) {
          entityIds.add(n.data.entityId);
        }
      });

      get().pushSnapshot();
      const now = new Date().toISOString();
      updateActiveProject((p) => ({
        ...p,
        entities: p.entities.map((e) =>
          entityIds.has(e.id) ? { ...e, ...patch, updatedAt: now } : e
        ),
        boards: p.boards.map((b) => ({
          ...b,
          nodes: b.nodes.map((n) => {
            const matchById = b.id === p.activeBoardId && idSet.has(n.id);
            const matchByEntity =
              n.data.entityId !== undefined && entityIds.has(n.data.entityId);
            if ((!matchById && !matchByEntity) || n.data.kind === 'group') {
              return n;
            }
            const nextData = { ...n.data };
            if (patch.kind !== undefined) nextData.kind = patch.kind;
            if (patch.color !== undefined) nextData.color = patch.color;
            return { ...n, data: nextData };
          }),
          updatedAt: now,
        })),
      }));
    },

    updateMultipleNodesAffiliations: (nodeIds, mode, affiliation) => {
      if (nodeIds.length === 0) return;
      const trimmed = (affiliation ?? '').trim();
      if ((mode === 'add' || mode === 'replace') && !trimmed) return;

      const board = get().getActiveBoard();
      const idSet = new Set(nodeIds);
      const entityIds = new Set<string>();
      board.nodes.forEach((n) => {
        if (idSet.has(n.id) && n.data.kind !== 'group' && n.data.entityId) {
          entityIds.add(n.data.entityId);
        }
      });
      if (entityIds.size === 0) return;

      get().pushSnapshot();
      const now = new Date().toISOString();
      updateActiveProject((p) => ({
        ...p,
        entities: p.entities.map((e) => {
          if (!entityIds.has(e.id)) return e;
          const current = getEntityAffiliations(e);
          const nextList =
            mode === 'clear'
              ? []
              : mode === 'replace'
              ? [trimmed]
              : current.includes(trimmed)
              ? current
              : [...current, trimmed];
          return {
            ...e,
            ...buildAffiliationsPatch(nextList),
            updatedAt: now,
          };
        }),
      }));
    },

    updateMultipleNodesTags: (nodeIds, mode, tag) => {
      if (nodeIds.length === 0) return;
      const clean = (tag ?? '').trim().replace(/^#/, '');
      if ((mode === 'add' || mode === 'remove') && !clean) return;

      const board = get().getActiveBoard();
      const idSet = new Set(nodeIds);
      const entityIds = new Set<string>();
      board.nodes.forEach((n) => {
        if (idSet.has(n.id) && n.data.kind !== 'group' && n.data.entityId) {
          entityIds.add(n.data.entityId);
        }
      });
      if (entityIds.size === 0) return;

      get().pushSnapshot();
      const now = new Date().toISOString();
      updateActiveProject((p) => ({
        ...p,
        entities: p.entities.map((e) => {
          if (!entityIds.has(e.id)) return e;
          const nextTags =
            mode === 'clear'
              ? []
              : mode === 'remove'
              ? e.tags.filter((t) => t !== clean)
              : e.tags.includes(clean)
              ? e.tags
              : [...e.tags, clean];
          return { ...e, tags: nextTags, updatedAt: now };
        }),
      }));
    },

    updateMultipleNodesDataPatch: (nodeIds, patch) => {
      if (nodeIds.length === 0) return;
      const idSet = new Set(nodeIds);
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          idSet.has(n.id) && n.data.kind !== 'group'
            ? { ...n, data: { ...n.data, ...patch } }
            : n
        ),
      }));
    },

    updateMultipleNodesGroupLink: (nodeIds, groupId, linked) => {
      if (nodeIds.length === 0) return;
      const idSet = new Set(nodeIds);
      const entityMap = new Map(
        get()
          .getActiveProject()
          .entities.map((e) => [e.id, e])
      );
      get().pushSnapshot();
      updateActiveBoard((b) => {
        let nextNodes = b.nodes.map((n) => {
          if (!idSet.has(n.id) || n.data.kind === 'group') return n;
          const current = getNodeLinkedGroupIds(n.data);
          const nextIds = linked
            ? current.includes(groupId)
              ? current
              : [...current, groupId]
            : current.filter((id) => id !== groupId);
          return {
            ...n,
            data: { ...n.data, ...buildLinkedGroupPatch(nextIds) },
          };
        });
        nextNodes = fitGroupsToLinkedNodes(nextNodes, entityMap, groupId);
        return { ...b, nodes: nextNodes };
      });
    },

    updateMultipleNodesCustomField: (nodeIds, fieldId, value) => {
      if (nodeIds.length === 0) return;
      const board = get().getActiveBoard();
      const idSet = new Set(nodeIds);
      const entityIds = new Set<string>();
      board.nodes.forEach((n) => {
        if (idSet.has(n.id) && n.data.kind !== 'group' && n.data.entityId) {
          entityIds.add(n.data.entityId);
        }
      });
      if (entityIds.size === 0) return;

      get().pushSnapshot();
      const now = new Date().toISOString();
      updateActiveProject((p) => ({
        ...p,
        entities: p.entities.map((e) =>
          entityIds.has(e.id)
            ? {
                ...e,
                customValues: { ...e.customValues, [fieldId]: value },
                updatedAt: now,
              }
            : e
        ),
      }));
    },

    updateMultipleEdgesData: (edgeIds, patch) => {
      if (edgeIds.length === 0) return;
      const idSet = new Set(edgeIds);
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.map((e) => {
          if (!idSet.has(e.id)) return e;
          const prevData = e.data ?? buildDefaultEdgeData();
          let nextData: EcoEdgeData = { ...prevData, ...patch };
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

    deleteMultipleEdges: (edgeIds) => {
      if (edgeIds.length === 0) return;
      const idSet = new Set(edgeIds);
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.filter((e) => !idSet.has(e.id)),
      }));
      set((state) => ({
        selectedEdgeId:
          state.selectedEdgeId && idSet.has(state.selectedEdgeId)
            ? null
            : state.selectedEdgeId,
      }));
    },

    setMultipleNodesMinimized: (nodeIds, minimized) => {
      if (nodeIds.length === 0) return;
      const idSet = new Set(nodeIds);
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          idSet.has(n.id) && n.data.kind !== 'group'
            ? { ...n, data: { ...n.data, minimized } }
            : n
        ),
      }));
    },

    deleteMultipleNodes: (nodeIds) => {
      if (nodeIds.length === 0) return;
      const idSet = new Set(nodeIds);
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes
          .filter((n) => !idSet.has(n.id))
          .map((n) =>
            n.data.linkedGroupId && idSet.has(n.data.linkedGroupId)
              ? { ...n, data: { ...n.data, linkedGroupId: undefined } }
              : n
          ),
        edges: b.edges.filter(
          (e) => !idSet.has(e.source) && !idSet.has(e.target)
        ),
      }));
      set({ selectedNodeId: null, selectedEdgeId: null });
    },

    setFilterRelationType: (rt) => set({ filterRelationType: rt }),
    setFilterMinStrength: (minStrength) =>
      set({ filterMinStrength: Math.max(1, Math.min(5, Math.round(minStrength))) }),
    setFocusHopDepth: (depth) => set({ focusHopDepth: depth }),
    setSketchStyle: (enabled) => {
      try {
        localStorage.setItem(SKETCH_STYLE_KEY, String(enabled));
      } catch {
        // ignore
      }
      set({ sketchStyle: enabled });
    },
    setDiffCompareBoardId: (boardId) => set({ diffCompareBoardId: boardId }),

    toggleGroupCollapsed: (groupNodeId) => {
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          n.id === groupNodeId && n.data.kind === 'group'
            ? {
                ...n,
                data: {
                  ...n.data,
                  groupCollapsed: !n.data.groupCollapsed,
                },
              }
            : n
        ),
      }));
    },

    addFamilyRelative: (sourceNodeId, relation) => {
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();
      const srcNode = board.nodes.find((n) => n.id === sourceNodeId);
      if (!srcNode || srcNode.data.kind === 'group') return null;
      const srcEnt = srcNode.data.entityId
        ? proj.entities.find((e) => e.id === srcNode.data.entityId)
        : undefined;
      const baseGen = srcEnt?.generation ?? 0;

      const nextGen =
        relation === 'parent'
          ? Math.max(-2, baseGen - 1)
          : relation === 'child'
          ? Math.min(2, baseGen + 1)
          : baseGen;

      const defaultName =
        relation === 'parent'
          ? `${srcEnt?.name ?? '人物'}の親`
          : relation === 'spouse'
          ? `${srcEnt?.name ?? '人物'}の配偶者`
          : `${srcEnt?.name ?? '人物'}の子`;

      const pos =
        relation === 'parent'
          ? { x: srcNode.position.x, y: srcNode.position.y - 240 }
          : relation === 'spouse'
          ? { x: srcNode.position.x + 340, y: srcNode.position.y }
          : { x: srcNode.position.x, y: srcNode.position.y + 240 };

      const newNodeId = get().addNodeWithNewEntity('character', pos, {
        name: defaultName,
        role:
          relation === 'parent'
            ? '親'
            : relation === 'spouse'
            ? '配偶者'
            : '子',
        generation: nextGen,
        genogramGender:
          relation === 'spouse'
            ? srcEnt?.genogramGender === 'male'
              ? 'female'
              : srcEnt?.genogramGender === 'female'
              ? 'male'
              : 'unknown'
            : 'unknown',
        affiliation: srcEnt?.affiliation ?? '',
        affiliations: srcEnt?.affiliations,
      });

      if (relation === 'parent') {
        get().connectNodesDirect(newNodeId, sourceNodeId, {
          relationType: 'family',
          direction: 'unidirectional',
          label: '親子',
          strength: 4,
          genogramStyle: 'parent_child',
          curveStyle: 'smoothstep',
        });
      } else if (relation === 'spouse') {
        get().connectNodesDirect(sourceNodeId, newNodeId, {
          relationType: 'family',
          direction: 'undirected',
          label: '婚姻',
          strength: 4,
          genogramStyle: 'marriage',
          curveStyle: 'straight',
        });
      } else {
        get().connectNodesDirect(sourceNodeId, newNodeId, {
          relationType: 'family',
          direction: 'unidirectional',
          label: '親子',
          strength: 4,
          genogramStyle: 'parent_child',
          curveStyle: 'smoothstep',
        });
      }

      set({ selectedNodeId: newNodeId, selectedEdgeId: null });
      return newNodeId;
    },

    importParsedQuickData: (parsed, options) => {
      if (parsed.nodes.length === 0 && parsed.edges.length === 0) {
        return { addedNodes: 0, addedEdges: 0 };
      }

      get().pushSnapshot();
      const now = new Date().toISOString();
      const proj = get().getActiveProject();
      const board = get().getActiveBoard();

      const nextEntities = [...proj.entities];
      const entityByName = new Map<string, EntityProfile>();
      for (const e of nextEntities) {
        entityByName.set(e.name.trim(), e);
      }

      const nextNodes: AppEcoNode[] = [...board.nodes];
      const nodeByEntityId = new Map<string, AppEcoNode>();
      for (const n of nextNodes) {
        if (n.data.kind !== 'group' && n.data.entityId) {
          nodeByEntityId.set(n.data.entityId, n);
        }
      }

      // 陣営枠の自動作成（オプション有効時）
      const groupByAff = new Map<string, string>();
      if (options?.createAffiliationGroups) {
        for (const n of nextNodes) {
          if (n.data.kind === 'group') {
            const key = (n.data.affiliationTag || n.data.title || '').trim();
            if (key) groupByAff.set(key, n.id);
          }
        }
      }

      const accentCycle: AccentColor[] = [
        'indigo',
        'sky',
        'emerald',
        'amber',
        'rose',
        'violet',
        'teal',
      ];

      let addedNodes = 0;
      const nameToNodeId = new Map<string, string>();

      for (let i = 0; i < parsed.nodes.length; i++) {
        const pn = parsed.nodes[i];
        const cleanName = pn.name.trim();
        if (!cleanName) continue;

        let entity = entityByName.get(cleanName);
        if (!entity) {
          const kind = pn.kind ?? 'character';
          const affs = pn.affiliation
            ? pn.affiliation
                .split(/[;；/／]/)
                .map((s) => s.trim())
                .filter(Boolean)
            : [];
          entity = {
            id: `ent_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
            kind,
            name: cleanName,
            ruby: '',
            role: pn.role ?? '',
            affiliation: affs[0] ?? '',
            affiliations: affs,
            ageOrSpec: pn.ageOrSpec ?? '',
            genderOrType: pn.genderOrType ?? '',
            genogramGender: pn.genogramGender,
            isDeceased: pn.isDeceased,
            generation: pn.generation,
            tagline: pn.tagline ?? '',
            bio: '',
            tags: pn.tags ?? [],
            color: accentCycle[nextEntities.length % accentCycle.length],
            customValues: {},
            updatedAt: now,
          };
          nextEntities.push(entity);
          entityByName.set(cleanName, entity);
        }

        let linkedGroupId: string | undefined;
        if (options?.createAffiliationGroups && entity.affiliation) {
          const affKey = entity.affiliation.trim();
          if (affKey) {
            let gid = groupByAff.get(affKey);
            if (!gid) {
              gid = `grp_${Date.now()}_${groupByAff.size}_${Math.random().toString(36).slice(2, 5)}`;
              const gColor = accentCycle[groupByAff.size % accentCycle.length];
              nextNodes.unshift({
                id: gid,
                type: 'groupFrame',
                position: { x: 80 + groupByAff.size * 380, y: 80 },
                style: { width: 340, height: 260 },
                zIndex: -10,
                data: {
                  kind: 'group',
                  title: affKey,
                  affiliationTag: affKey,
                  color: gColor,
                  groupWidth: 340,
                  groupHeight: 260,
                },
              });
              groupByAff.set(affKey, gid);
            }
            linkedGroupId = gid;
          }
        }

        let boardNode = nodeByEntityId.get(entity.id);
        if (!boardNode) {
          const pos = findOpenPositionNear(nextNodes, get().viewportCenter);
          const nodeId = `node_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
          boardNode = {
            id: nodeId,
            type: 'characterCard',
            position: pos,
            data: {
              kind: entity.kind,
              entityId: entity.id,
              title: entity.name,
              color: entity.color,
              ...(linkedGroupId
                ? { linkedGroupId, linkedGroupIds: [linkedGroupId] }
                : {}),
            },
          };
          nextNodes.push(boardNode);
          nodeByEntityId.set(entity.id, boardNode);
          addedNodes++;
        }
        nameToNodeId.set(cleanName, boardNode.id);
      }

      const nextEdges: AppEcoEdge[] = [...board.edges];
      let addedEdges = 0;

      for (let i = 0; i < parsed.edges.length; i++) {
        const pe = parsed.edges[i];
        const srcId = nameToNodeId.get(pe.sourceName.trim());
        const tgtId = nameToNodeId.get(pe.targetName.trim());
        if (!srcId || !tgtId || srcId === tgtId) continue;

        const alreadyExists = nextEdges.some(
          (e) =>
            (e.source === srcId && e.target === tgtId) ||
            (e.source === tgtId && e.target === srcId && pe.direction !== 'unidirectional')
        );
        if (alreadyExists) continue;

        const edgeData = buildDefaultEdgeData(pe.relationType, {
          direction: pe.direction,
          label: pe.label,
          reverseLabel: pe.reverseLabel,
          strength: pe.strength,
          genogramStyle: pe.genogramStyle,
          description: pe.description,
        });

        nextEdges.push({
          id: `edge_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          source: srcId,
          target: tgtId,
          type: 'relation',
          data: edgeData,
        });
        addedEdges++;
      }

      const entityMap = new Map(nextEntities.map((e) => [e.id, e]));
      let finalNodes = nextNodes;
      const layout = options?.autoLayout ?? 'force';
      if (layout === 'force') {
        finalNodes = computeForceEcoLayout(nextNodes, nextEdges, entityMap);
      } else if (layout === 'genogram') {
        finalNodes = computeGenogramLayout(nextNodes, nextEdges, entityMap);
      } else if (layout === 'affiliation') {
        finalNodes = computeAffiliationGridLayout(nextNodes, nextEdges, entityMap);
      }

      updateActiveProject((p) => ({
        ...p,
        entities: nextEntities,
        boards: p.boards.map((b) =>
          b.id === p.activeBoardId
            ? {
                ...b,
                layoutMode: layout === 'none' ? b.layoutMode : layout,
                nodes: finalNodes,
                edges: nextEdges,
                updatedAt: now,
              }
            : b
        ),
      }));
      set({ pendingFitView: true });
      return { addedNodes, addedEdges };
    },
  };
});
