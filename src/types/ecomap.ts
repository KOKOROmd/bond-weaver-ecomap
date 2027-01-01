import type { Node, Edge } from '@xyflow/react';
import type {
  AccentColor,
  CustomFieldDefinition,
  ExternalModuleRef,
} from './shared';

export type {
  AccentColor,
  CustomFieldDefinition,
  CustomFieldType,
  ExternalModuleRef,
  SuiteExportEnvelope,
  UiThemeMode,
} from './shared';

/**
 * エコマップ上のノード種別
 */
export type EcoNodeKind =
  | 'character'    // 人物・キャラクター
  | 'organization' // 組織・陣営・学校・ギルド・家族
  | 'place'        // 拠点・場所・環境資源
  | 'concept'      // 出来事・事件・秘密・重要アイテム
  | 'note'         // 設定メモ・注釈
  | 'group';       // 陣営枠・エリア枠（リサイズ可能な背景フレーム）

/**
 * ジェノグラム（家族図）用の性別記号
 */
export type GenogramGender = 'male' | 'female' | 'other' | 'unknown';

/**
 * ジェノグラム（家族図）用の関係線記号
 */
export type GenogramEdgeStyle =
  | 'none'
  | 'marriage'      // 婚姻（実線）
  | 'cohabitation'  // 事実婚・同棲（破線）
  | 'separation'    // 別居（斜線1本 /）
  | 'divorce'       // 離婚（斜線2本 //）
  | 'parent_child'  // 親子（直交線）
  | 'adoptive'      // 養子縁組（破線・直交）
  | 'close'         // 極めて親密（二重線 ═）
  | 'fused'         // 癒着・過密（三重線 ≡）
  | 'cutoff';       // 断絶・絶縁（区切り線 ||）

/**
 * プロジェクト横断で管理するキャラクター／組織／要素のマスターデータ。
 * 複数のエコマップボード間で同一エンティティを共有でき、
 * 将来的にフローチャート側の登場キャラとも entityId で統合可能。
 */
export interface EntityProfile {
  id: string;
  kind: Exclude<EcoNodeKind, 'group'>;
  name: string;
  ruby: string;              // ふりがな / 英語名 / 通称
  avatarDataUrl?: string;    // アップロード画像（縮小済みDataURL）
  avatarEmoji?: string;      // 任意の絵文字アイコン
  role: string;              // 役割 / 職業 / 立場 / 続柄
  affiliation: string;       // 所属 / 陣営 / グループ（後方互換・表示用）
  affiliations?: string[];   // 複数所属 / 陣営リスト（2つ以上の陣営に同時所属可能）
  ageOrSpec: string;         // 年齢 / 種族 / 規模など
  genderOrType: string;      // 性別 / 属性 / 性格タイプなど
  // ジェノグラム（家族図）要素
  genogramGender?: GenogramGender; // □男性 / ○女性 / ◇その他 / ?不明
  isDeceased?: boolean;            // 故人（記号に✕を重ねて表示）
  generation?: number;             // 世代（-2:祖父母, -1:親, 0:本人, 1:子, 2:孫）
  tagline: string;           // 一言キャッチコピー・特徴
  bio: string;               // 詳細設定・経歴・性格メモ
  tags: string[];            // 検索・分類用タグ
  color: AccentColor;
  customValues: Record<string, string | number | boolean>;
  externalRefs?: ExternalModuleRef[];
  updatedAt: string;
}

/**
 * キャンバス上の1ノードのデータ
 */
export interface EcoNodeData extends Record<string, unknown> {
  kind: EcoNodeKind;
  entityId?: string;         // EntityProfile.id への参照（group 以外は基本紐づく）
  // 所属する陣営・エリア枠（group ノードの id）へのリンク（複数枠に同時リンク可能）
  linkedGroupId?: string;
  linkedGroupIds?: string[];
  // ボード固有の上書き・状態メモ
  statusNote?: string;       // 例: "第1話時点では記憶喪失", "このルートでは敵対"
  isFocus?: boolean;         // エコマップの中心人物（フォーカス）フラグ
  minimized?: boolean;       // 最小表示トグル
  // 別マップ（別時期・別勢力図など）へのジャンプリンク
  linkedBoardId?: string;
  linkedNodeId?: string;
  // group（背景フレーム）用またはエンティティ未紐づけ時のフォールバック
  title?: string;
  summary?: string;
  color?: AccentColor;
  groupWidth?: number;
  groupHeight?: number;
  groupSubtitle?: string;
  affiliationTag?: string;
  groupShape?: 'rect' | 'circle'; // 四角枠 / 円形（同居世帯枠）
  groupCollapsed?: boolean;       // グループ折りたたみ（集約エッジ表示）
  isKeyPerson?: boolean;          // キーパーソン二重枠表示
}

export type AppEcoNode = Node<EcoNodeData>;

/**
 * 関係性のカテゴリ（エコマップ標準記号＋創作相関図対応）
 */
export type RelationType =
  | 'strong'   // 強い絆・深い信頼・重要支援（太実線）
  | 'trust'    // 友好・協力・信頼（実線）
  | 'love'     // 好意・恋愛・執着（ローズ実線）
  | 'family'   // 血縁・家族・師弟・主従（アンバー実線）
  | 'tension'  // 緊張・対立・ストレス・敵対（ギザギザ線）
  | 'weak'     // 希薄・疎遠・秘密・一方的関心（破線）
  | 'neutral'; // 通常・業務・知人（スレート実線）

export type RelationDirection =
  | 'bidirectional'  // 双方向（←→）
  | 'unidirectional' // 片方向（→）
  | 'asymmetric'     // 非対称・双方別ラベル（A→B / B→A）
  | 'undirected';    // 矢印なし（—）

export type RelationCurveStyle = 'bezier' | 'smoothstep' | 'straight';

export type EnergyFlowDirection = 'none' | 'to_target' | 'to_source' | 'both';

export interface EcoEdgeData extends Record<string, unknown> {
  relationType: RelationType;
  direction: RelationDirection;
  label: string;             // 共通ラベル、または source → target の関係ラベル
  reverseLabel?: string;     // direction === 'asymmetric' 時の target → source ラベル
  strength: 1 | 2 | 3 | 4 | 5;
  description?: string;      // 関係の詳細エピソード・背景メモ
  color?: AccentColor;
  curveStyle?: RelationCurveStyle;
  dashed?: boolean;
  zigzag?: boolean;          // ギザギザ線（緊張・葛藤・対立表現）
  genogramStyle?: GenogramEdgeStyle; // ジェノグラム関係記号（婚姻/離婚/別居/親子/親密/癒着/断絶）
  energyFlow?: EnergyFlowDirection;  // Ann Hartman式 エネルギー・資源の流れ矢印
  animated?: boolean;
}

export type AppEcoEdge = Edge<EcoEdgeData>;

export type EcoLayoutMode = 'free' | 'radial' | 'circle' | 'affiliation' | 'genogram' | 'force';

/**
 * 1つのエコマップ（相関図ボード）
 */
export interface EcoMapBoard {
  id: string;
  name: string;              // 例: "全体相関図（序盤）", "王宮・騎士団内訳"
  category: string;          // 例: "全体相関図", "勢力別", "ルート・時期別", "支援マップ"
  eraOrScope: string;        // 例: "第1話〜第3話", "聖女ルート", "2027年春時点"
  description: string;
  color: AccentColor;
  layoutMode?: EcoLayoutMode; // 最後に適用した自動配置ルール（被り解消時に継承）
  nodes: AppEcoNode[];
  edges: AppEcoEdge[];
  updatedAt: string;
}

export type EcoProjectPreset = 'creative' | 'trpg' | 'novel' | 'welfare';

export interface EcoMapProject {
  schemaVersion: 1;
  moduleType: 'ecomap';
  id: string;
  name: string;
  subtitle: string;
  preset: EcoProjectPreset;
  // 用途に応じて表示名を変更できる軸ラベル
  affiliationLabel: string;  // 例: "所属 / 陣営", "支援区分 / 領域"
  roleLabel: string;         // 例: "役割 / 職業", "続柄 / 立場"
  eraLabel: string;          // 例: "時期 / ルート", "作成時点 / フェーズ"
  customFields: CustomFieldDefinition[];
  entities: EntityProfile[];
  boards: EcoMapBoard[];
  activeBoardId: string;
  updatedAt: string;
}
