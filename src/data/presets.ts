import type {
  CustomFieldDefinition,
  EcoMapProject,
  EcoProjectPreset,
  EntityProfile,
} from '../types/ecomap';

export interface PresetMeta {
  label: string;
  description: string;
  affiliationLabel: string;
  roleLabel: string;
  eraLabel: string;
  fields: Omit<CustomFieldDefinition, 'id'>[];
}

export const ECO_PRESET_META: Record<EcoProjectPreset, PresetMeta> = {
  creative: {
    label: 'ゲーム・創作キャラ相関図',
    description: '主人公・ヒロイン・勢力・秘密や好感度を管理するRPG/ADV向け',
    affiliationLabel: '所属 / 陣営',
    roleLabel: '役割 / 職業',
    eraLabel: '時期 / ルート',
    fields: [
      {
        name: '属性 / スキル',
        type: 'text',
        showOnCard: true,
        placeholder: '例: 光魔法 / 剣術',
      },
      {
        name: '初期好感度',
        type: 'number',
        showOnCard: true,
        placeholder: '例: 50',
      },
      {
        name: '攻略対象 / 主要',
        type: 'boolean',
        showOnCard: true,
      },
      {
        name: 'スタンス',
        type: 'select',
        options: ['味方', '中立', 'ライバル', '敵対', '不明'],
        showOnCard: true,
      },
    ],
  },
  trpg: {
    label: 'TRPG シナリオ・NPC相関図',
    description: 'PC・NPC・黒幕・探索拠点・秘匿HOの繋がりを整理するGM/PL向け',
    affiliationLabel: '所属 / 組織',
    roleLabel: 'HO / 立場',
    eraLabel: 'フェーズ / 調査時点',
    fields: [
      {
        name: '秘匿 / 裏設定',
        type: 'text',
        showOnCard: false,
        placeholder: 'GM用・秘匿メモ',
      },
      {
        name: '戦闘力 / 脅威度',
        type: 'number',
        showOnCard: true,
        placeholder: '例: 3',
      },
      {
        name: '生存状態',
        type: 'select',
        options: ['生存', '行方不明', '負傷', 'ロスト', '不明'],
        showOnCard: true,
      },
      {
        name: '重要参考人',
        type: 'boolean',
        showOnCard: true,
      },
    ],
  },
  novel: {
    label: '小説・漫画・群像劇',
    description: '登場人物の性格・家系・伏線・物語の章ごとの関係変化を管理',
    affiliationLabel: '所属 / 家系・学園',
    roleLabel: '立ち位置',
    eraLabel: '章 / 巻・時期',
    fields: [
      {
        name: '一人称 / 口調',
        type: 'text',
        showOnCard: true,
        placeholder: '例: 俺 / 敬語',
      },
      {
        name: 'モチーフ',
        type: 'text',
        showOnCard: false,
        placeholder: '例: 銀の懐中時計',
      },
      {
        name: '登場フェーズ',
        type: 'select',
        options: ['序盤', '中盤', '終盤', '回想のみ'],
        showOnCard: true,
      },
      {
        name: 'キーパーソン',
        type: 'boolean',
        showOnCard: true,
      },
    ],
  },
  welfare: {
    label: '支援・生活エコマップ',
    description: '本人を中心に家族・医療機関・福祉サービス・地域資源の繋がりを可視化',
    affiliationLabel: '支援区分 / 領域',
    roleLabel: '続柄 / 担当役割',
    eraLabel: '作成時点 / 見直し期',
    fields: [
      {
        name: '連絡頻度',
        type: 'select',
        options: ['毎日', '週数回', '月数回', '必要時のみ', '疎遠'],
        showOnCard: true,
      },
      {
        name: '支援の方向性',
        type: 'select',
        options: ['公的支援', 'インフォーマル', '家族・親族', '医療・専門'],
        showOnCard: true,
      },
      {
        name: 'キーパーソン',
        type: 'boolean',
        showOnCard: true,
      },
      {
        name: '連絡先 / 備考',
        type: 'text',
        showOnCard: false,
        placeholder: 'メモ',
      },
    ],
  },
};

export function createBlankProject(
  name: string,
  preset: EcoProjectPreset
): EcoMapProject {
  const meta = ECO_PRESET_META[preset];
  const now = new Date().toISOString();
  const customFields: CustomFieldDefinition[] = meta.fields.map((f, idx) => ({
    ...f,
    id: `cf_${preset}_${idx + 1}`,
  }));

  const firstEntityId = `ent_${Date.now()}_1`;
  const firstNodeId = `node_${Date.now()}_1`;
  const boardId = `board_${Date.now()}_1`;

  const firstEntity: EntityProfile = {
    id: firstEntityId,
    kind: 'character',
    name: preset === 'welfare' ? '本人（中心人物）' : '主人公',
    ruby: preset === 'welfare' ? '' : 'しゅじんこう',
    avatarEmoji: preset === 'welfare' ? '👤' : '⭐',
    role: preset === 'welfare' ? '本人' : '主人公',
    affiliation: preset === 'welfare' ? '家族・本人' : 'メインパーティ',
    ageOrSpec: '',
    genderOrType: '',
    tagline: '',
    bio: '',
    tags: [],
    color: 'indigo',
    customValues: {},
    updatedAt: now,
  };

  return {
    schemaVersion: 1,
    moduleType: 'ecomap',
    id: `eco_proj_${Date.now()}`,
    name: name.trim() || '新規エコマップ',
    subtitle: meta.description,
    preset,
    affiliationLabel: meta.affiliationLabel,
    roleLabel: meta.roleLabel,
    eraLabel: meta.eraLabel,
    customFields,
    entities: [firstEntity],
    activeBoardId: boardId,
    updatedAt: now,
    boards: [
      {
        id: boardId,
        name: '全体エコマップ',
        category: '全体相関図',
        eraOrScope: '初期状態',
        description: '',
        color: 'indigo',
        updatedAt: now,
        nodes: [
          {
            id: firstNodeId,
            type: 'characterCard',
            position: { x: 420, y: 240 },
            data: {
              kind: 'character',
              entityId: firstEntityId,
              isFocus: true,
              statusNote: '',
            },
          },
        ],
        edges: [],
      },
    ],
  };
}

export function createSampleEcoProject(): EcoMapProject {
  const now = new Date().toISOString();
  const presetMeta = ECO_PRESET_META.creative;

  const customFields: CustomFieldDefinition[] = [
    {
      id: 'cf_skill',
      name: '属性 / 能力',
      type: 'text',
      showOnCard: true,
      placeholder: '例: 光魔法 / 剣術',
    },
    {
      id: 'cf_stance',
      name: 'スタンス',
      type: 'select',
      options: ['味方', '中立', 'ライバル', '敵対', '不明'],
      showOnCard: true,
    },
    {
      id: 'cf_key',
      name: '主要キャラ',
      type: 'boolean',
      showOnCard: true,
    },
    {
      id: 'cf_secret',
      name: '裏設定メモ',
      type: 'text',
      showOnCard: false,
      placeholder: 'ネタバレ・伏線メモ',
    },
  ];

  const entities: EntityProfile[] = [
    {
      id: 'ent_ren',
      kind: 'character',
      name: 'レン・アークライト',
      ruby: 'Ren Arclight',
      avatarEmoji: '⚔️',
      role: '主人公 / 見習い星詠み騎士',
      affiliation: '王立騎士団',
      ageOrSpec: '18歳 / 人間',
      genderOrType: '男性',
      tagline: '失われた記憶を追う、星紋を宿す青年',
      bio: '辺境の村で育った青年。10年前の星蝕事件の唯一の生き残りであり、左手に古代の星紋を持つ。仲間想いで真っ直ぐな性格。',
      tags: ['主人公', '星紋', '王都編'],
      color: 'indigo',
      customValues: {
        cf_skill: '星剣術',
        cf_stance: '味方',
        cf_key: true,
        cf_secret: '実は先代王族の血を引いている',
      },
      updatedAt: now,
    },
    {
      id: 'ent_aria',
      kind: 'character',
      name: 'アリア・セレスティア',
      ruby: 'Aria Celestia',
      avatarEmoji: '✨',
      role: '星の大聖女',
      affiliation: '星辰教会',
      ageOrSpec: '17歳 / 人間',
      genderOrType: '女性',
      tagline: '世界の均衡を祈り続ける慈愛の聖女',
      bio: '王国の結界を維持する大聖女。穏やかで献身的だが、自身の命を削って結界を保っていることを周囲には隠している。',
      tags: ['ヒロイン', '聖女ルート'],
      color: 'rose',
      customValues: {
        cf_skill: '光・治癒魔法',
        cf_stance: '味方',
        cf_key: true,
        cf_secret: '幼少期にレンと一度会っている',
      },
      updatedAt: now,
    },
    {
      id: 'ent_kael',
      kind: 'character',
      name: 'カエル・ヴァイス',
      ruby: 'Kael Weiss',
      avatarEmoji: '🛡️',
      role: '第一騎士団 副長',
      affiliation: '王立騎士団',
      ageOrSpec: '22歳 / 人間',
      genderOrType: '男性',
      tagline: '厳格さの裏に仲間への深い情を秘める先輩',
      bio: 'レンの指導役を務める実力派騎士。規則に厳しいが誰よりも部下を気にかけており、教会上層部の不審な動きを独自に探っている。',
      tags: ['騎士団', '相棒候補'],
      color: 'sky',
      customValues: {
        cf_skill: '氷槍術',
        cf_stance: '味方',
        cf_key: true,
      },
      updatedAt: now,
    },
    {
      id: 'ent_noct',
      kind: 'character',
      name: 'ノクト・クロウ',
      ruby: 'Noct Crow',
      avatarEmoji: '🌙',
      role: '仮面の情報屋 / 暗躍者',
      affiliation: '月影の結社',
      ageOrSpec: '年齢不詳',
      genderOrType: '男性',
      tagline: '真実を売り買いする、敵か味方か読めない男',
      bio: '王都の裏社会を仕切る謎の情報屋。レンに対して異様な執着を見せ、試すような言動を繰り返す。',
      tags: ['ライバル', '裏社会'],
      color: 'violet',
      customValues: {
        cf_skill: '影操作・情報網',
        cf_stance: 'ライバル',
        cf_key: true,
        cf_secret: '10年前の事件の真相を知る生き証人',
      },
      updatedAt: now,
    },
    {
      id: 'ent_valen',
      kind: 'character',
      name: 'ヴァレン枢機卿',
      ruby: 'Cardinal Valen',
      avatarEmoji: '👑',
      role: '星辰教会 最高指導者',
      affiliation: '星辰教会',
      ageOrSpec: '54歳 / 人間',
      genderOrType: '男性',
      tagline: '秩序のためなら犠牲を厭わない冷徹な賢者',
      bio: '王国の実権を握る大司教。アリアを聖女として保護する一方、星紋を持つレンを「災厄の種」として警戒・排除しようとしている。',
      tags: ['黒幕候補', '教会'],
      color: 'amber',
      customValues: {
        cf_skill: '禁呪・政治力',
        cf_stance: '敵対',
      },
      updatedAt: now,
    },
    {
      id: 'ent_org_knights',
      kind: 'organization',
      name: '王立星詠み騎士団',
      ruby: 'Royal Astral Knights',
      avatarEmoji: '🏰',
      role: '王都防衛・魔物討伐組織',
      affiliation: '王立騎士団',
      ageOrSpec: '約300名',
      genderOrType: '公的機関',
      tagline: '王国の盾となる精鋭騎士団',
      bio: '王家直属の騎士団。近年は教会との権限争いが表面化しつつある。',
      tags: ['組織', '拠点'],
      color: 'teal',
      customValues: {
        cf_stance: '味方',
      },
      updatedAt: now,
    },
    {
      id: 'ent_event_eclipse',
      kind: 'concept',
      name: '10年前の「星蝕事件」',
      ruby: 'The Eclipse Incident',
      avatarEmoji: '☄️',
      role: '物語すべての発端',
      affiliation: '世界観・過去事件',
      ageOrSpec: '10年前',
      genderOrType: '重要事件',
      tagline: '辺境の村が一夜で消滅した謎の大災厄',
      bio: 'レンの記憶喪失・アリアの聖女覚醒・ノクトの暗躍すべてが交差する重大事件。',
      tags: ['伏線', '重要事件'],
      color: 'violet',
      customValues: {},
      updatedAt: now,
    },
  ];

  const boardMainId = 'board_eco_main';
  const boardChurchId = 'board_eco_church';

  return {
    schemaVersion: 1,
    moduleType: 'ecomap',
    id: 'eco_proj_sample_1',
    name: '星詠みの王国 - キャラクター相関図',
    subtitle: 'サンプル：人物設定・非対称感情・対立（ギザギザ線）・複数時期マップ',
    preset: 'creative',
    affiliationLabel: presetMeta.affiliationLabel,
    roleLabel: presetMeta.roleLabel,
    eraLabel: presetMeta.eraLabel,
    customFields,
    entities,
    activeBoardId: boardMainId,
    updatedAt: now,
    boards: [
      {
        id: boardMainId,
        name: '全体相関図（序盤・王都編）',
        category: '全体相関図',
        eraOrScope: '第1話〜第3話',
        description: '主人公レンを中心とした王都編の基本相関図。対立・信頼・非対称な感情を整理。',
        color: 'indigo',
        updatedAt: now,
        nodes: [
          {
            id: 'grp_knights',
            type: 'groupFrame',
            position: { x: 40, y: 20 },
            style: { width: 690, height: 640 },
            zIndex: -10,
            data: {
              kind: 'group',
              title: '王立騎士団サイド',
              groupSubtitle: '主人公レンと信頼できる仲間たち',
              affiliationTag: '王立騎士団',
              color: 'sky',
              groupWidth: 690,
              groupHeight: 640,
            },
          },
          {
            id: 'grp_church',
            type: 'groupFrame',
            position: { x: 910, y: 20 },
            style: { width: 350, height: 620 },
            zIndex: -10,
            data: {
              kind: 'group',
              title: '星辰教会サイド',
              groupSubtitle: '聖女アリアと教会上層部の思惑',
              affiliationTag: '星辰教会',
              color: 'amber',
              groupWidth: 350,
              groupHeight: 620,
            },
          },
          {
            id: 'n_ren',
            type: 'characterCard',
            position: { x: 410, y: 128 },
            data: {
              kind: 'character',
              entityId: 'ent_ren',
              linkedGroupId: 'grp_knights',
              isFocus: true,
              statusNote: '序盤：騎士団に入団したばかり',
            },
          },
          {
            id: 'n_kael',
            type: 'characterCard',
            position: { x: 72, y: 128 },
            data: {
              kind: 'character',
              entityId: 'ent_kael',
              linkedGroupId: 'grp_knights',
            },
          },
          {
            id: 'n_org_knights',
            type: 'characterCard',
            position: { x: 72, y: 420 },
            data: {
              kind: 'organization',
              entityId: 'ent_org_knights',
              linkedGroupId: 'grp_knights',
            },
          },
          {
            id: 'n_aria',
            type: 'characterCard',
            position: { x: 944, y: 128 },
            data: {
              kind: 'character',
              entityId: 'ent_aria',
              linkedGroupId: 'grp_church',
              linkedBoardId: boardChurchId,
              linkedNodeId: 'nc_aria',
            },
          },
          {
            id: 'n_valen',
            type: 'characterCard',
            position: { x: 944, y: 400 },
            data: {
              kind: 'character',
              entityId: 'ent_valen',
              linkedGroupId: 'grp_church',
              linkedBoardId: boardChurchId,
              linkedNodeId: 'nc_valen',
            },
          },
          {
            id: 'n_noct',
            type: 'characterCard',
            position: { x: 410, y: 740 },
            data: {
              kind: 'character',
              entityId: 'ent_noct',
              statusNote: 'レンの正体に気づいている',
            },
          },
          {
            id: 'n_eclipse',
            type: 'characterCard',
            position: { x: 780, y: 740 },
            data: {
              kind: 'concept',
              entityId: 'ent_event_eclipse',
            },
          },
        ],
        edges: [
          {
            id: 'e_ren_aria',
            source: 'n_ren',
            target: 'n_aria',
            type: 'relation',
            data: {
              relationType: 'love',
              direction: 'asymmetric',
              label: '守りたい・惹かれる',
              reverseLabel: '懐かしさ・秘密を抱く',
              strength: 4,
              description: '初対面から不思議と惹かれ合う二人。アリアは幼少期の記憶に気づき始めている。',
              color: 'rose',
              curveStyle: 'bezier',
            },
          },
          {
            id: 'e_kael_ren',
            source: 'n_kael',
            target: 'n_ren',
            type: 'relation',
            data: {
              relationType: 'strong',
              direction: 'bidirectional',
              label: '師弟・強い信頼',
              strength: 4,
              description: '厳しくも頼れる先輩と後輩。背中を預け合う相棒へ成長していく。',
              color: 'emerald',
              curveStyle: 'bezier',
            },
          },
          {
            id: 'e_ren_valen',
            source: 'n_valen',
            target: 'n_ren',
            type: 'relation',
            data: {
              relationType: 'tension',
              direction: 'unidirectional',
              label: '警戒・排除対象',
              strength: 4,
              description: '星紋の力を危険視し、密かに監視をつけている。',
              color: 'rose',
              zigzag: true,
              curveStyle: 'bezier',
            },
          },
          {
            id: 'e_valen_aria',
            source: 'n_valen',
            target: 'n_aria',
            type: 'relation',
            data: {
              relationType: 'family',
              direction: 'asymmetric',
              label: '後見人・管理',
              reverseLabel: '敬意と小さな疑問',
              strength: 3,
              color: 'amber',
              curveStyle: 'bezier',
            },
          },
          {
            id: 'e_noct_ren',
            source: 'n_noct',
            target: 'n_ren',
            type: 'relation',
            data: {
              relationType: 'weak',
              direction: 'asymmetric',
              label: '執着・試練を与える',
              reverseLabel: '不信感・警戒',
              strength: 3,
              dashed: true,
              color: 'violet',
              curveStyle: 'bezier',
            },
          },
          {
            id: 'e_kael_org',
            source: 'n_kael',
            target: 'n_org_knights',
            type: 'relation',
            data: {
              relationType: 'neutral',
              direction: 'undirected',
              label: '副長として所属',
              strength: 2,
              color: 'teal',
              curveStyle: 'bezier',
            },
          },
          {
            id: 'e_noct_eclipse',
            source: 'n_noct',
            target: 'n_eclipse',
            type: 'relation',
            data: {
              relationType: 'weak',
              direction: 'unidirectional',
              label: '真相を知る',
              strength: 3,
              dashed: true,
              color: 'violet',
              curveStyle: 'bezier',
            },
          },
        ],
      },
      {
        id: boardChurchId,
        name: '星辰教会・内部関係図',
        category: '勢力別マップ',
        eraOrScope: '聖女ルート・中盤',
        description: '教会内部の緊張関係と、アリアを取り巻く環境の詳細マップ。',
        color: 'amber',
        updatedAt: now,
        nodes: [
          {
            id: 'nc_aria',
            type: 'characterCard',
            position: { x: 220, y: 140 },
            data: {
              kind: 'character',
              entityId: 'ent_aria',
              isFocus: true,
              statusNote: '中盤：結界の真実を知ってしまう',
              linkedBoardId: boardMainId,
              linkedNodeId: 'n_aria',
            },
          },
          {
            id: 'nc_valen',
            type: 'characterCard',
            position: { x: 640, y: 140 },
            data: {
              kind: 'character',
              entityId: 'ent_valen',
              statusNote: '儀式決行を急ぐ',
            },
          },
          {
            id: 'nc_eclipse',
            type: 'characterCard',
            position: { x: 430, y: 400 },
            data: {
              kind: 'concept',
              entityId: 'ent_event_eclipse',
              statusNote: '教会が記録を隠蔽していた事実',
            },
          },
        ],
        edges: [
          {
            id: 'ec_aria_valen',
            source: 'nc_aria',
            target: 'nc_valen',
            type: 'relation',
            data: {
              relationType: 'tension',
              direction: 'bidirectional',
              label: '理念の決裂・対立',
              strength: 5,
              zigzag: true,
              color: 'rose',
              curveStyle: 'bezier',
            },
          },
          {
            id: 'ec_valen_eclipse',
            source: 'nc_valen',
            target: 'nc_eclipse',
            type: 'relation',
            data: {
              relationType: 'weak',
              direction: 'unidirectional',
              label: '隠蔽・関与',
              strength: 4,
              dashed: true,
              color: 'amber',
              curveStyle: 'bezier',
            },
          },
        ],
      },
    ],
  };
}
