import React, { useMemo, useState } from 'react';
import {
  X,
  Sparkles,
  FileSpreadsheet,
  GitFork,
  Image as ImageIcon,
  Upload,
  CheckCircle2,
  Wand2,
} from 'lucide-react';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import { UI_THEMES } from '../../utils/colors';
import {
  parseCsvImport,
  parseGedcomImport,
  parseQuickRelationText,
} from '../../utils/formats';
import {
  extractProjectFromPngBuffer,
  extractProjectFromSvgString,
} from '../../utils/imageEmbed';
import { parseImportedProjectJson } from '../../utils/exporters';

interface ImportQuickModalProps {
  onClose: () => void;
}

type ImportTab = 'text' | 'csv' | 'gedcom' | 'image';

const SAMPLE_QUICK_TEXT = `# 陣営.名前 形式で所属も同時に設定できます
王宮.アリア (役割: 聖女, 特徴: 慈愛に満ちた祈り手)
騎士団.レン <-> 王宮.アリア: 護衛 / 信頼 [strong, 5]
騎士団.レン <-> 騎士団.カイン: 相棒・ライバル [trust, 4]
騎士団.カイン -> 帝国.ヴェイン: 警戒・因縁 [tension, 4]
王宮.アリア -> 帝国.ヴェイン: 秘めた記憶 [weak, 3]`;

const SAMPLE_CSV_EDGES = `source,target,relationType,direction,label,strength
レン,アリア,strong,bidirectional,護衛と信頼,5
レン,カイン,trust,bidirectional,相棒,4
カイン,ヴェイン,tension,unidirectional,敵対・警戒,4`;

const SAMPLE_GEDCOM = `0 HEAD
1 GEDC
2 VERS 5.5.1
0 @I1@ INDI
1 NAME 祖父 太郎
1 SEX M
1 DEAT Y
0 @I2@ INDI
1 NAME 祖母 花子
1 SEX F
0 @I3@ INDI
1 NAME 父 一郎
1 SEX M
0 @I4@ INDI
1 NAME 母 幸子
1 SEX F
0 @I5@ INDI
1 NAME 本人 健太
1 SEX M
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
0 @F2@ FAM
1 HUSB @I3@
1 WIFE @I4@
1 CHIL @I5@
0 TRLR`;

export const ImportQuickModal: React.FC<ImportQuickModalProps> = ({ onClose }) => {
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];
  const isLight = palette.isLight;

  const importParsedQuickData = useEcoMapStore((s) => s.importParsedQuickData);
  const importProjectJson = useEcoMapStore((s) => s.importProjectJson);

  const [tab, setTab] = useState<ImportTab>('text');
  const [quickText, setQuickText] = useState(SAMPLE_QUICK_TEXT);
  const [createAffGroups, setCreateAffGroups] = useState(true);
  const [layoutMode, setLayoutMode] = useState<'force' | 'affiliation' | 'genogram' | 'none'>('force');

  const [csvText, setCsvText] = useState('');
  const [gedText, setGedText] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const parsedTextPreview = useMemo(
    () => parseQuickRelationText(quickText),
    [quickText]
  );

  const parsedCsvPreview = useMemo(
    () => (csvText.trim() ? parseCsvImport(csvText) : { nodes: [], edges: [] }),
    [csvText]
  );

  const parsedGedPreview = useMemo(
    () => (gedText.trim() ? parseGedcomImport(gedText) : { nodes: [], edges: [] }),
    [gedText]
  );

  const handleApplyQuickText = () => {
    if (parsedTextPreview.nodes.length === 0) {
      setStatusMsg({ type: 'err', text: '取り込める人物・関係行が見つかりませんでした。' });
      return;
    }
    const res = importParsedQuickData(parsedTextPreview, {
      autoLayout: layoutMode,
      createAffiliationGroups: createAffGroups,
    });
    setStatusMsg({
      type: 'ok',
      text: `ノード ${res.addedNodes}件、関係線 ${res.addedEdges}件 を追加しました。`,
    });
    setTimeout(onClose, 650);
  };

  const handleApplyCsv = () => {
    if (parsedCsvPreview.nodes.length === 0 && parsedCsvPreview.edges.length === 0) {
      setStatusMsg({ type: 'err', text: '有効なCSV行が見つかりませんでした（1行目にヘッダーが必要です）。' });
      return;
    }
    const res = importParsedQuickData(parsedCsvPreview, {
      autoLayout: 'force',
      createAffiliationGroups: true,
    });
    setStatusMsg({
      type: 'ok',
      text: `CSVからノード ${res.addedNodes}件、関係線 ${res.addedEdges}件 を取り込みました。`,
    });
    setTimeout(onClose, 650);
  };

  const handleApplyGedcom = () => {
    if (parsedGedPreview.nodes.length === 0) {
      setStatusMsg({ type: 'err', text: 'GEDCOMの人物レコード（INDI）が見つかりませんでした。' });
      return;
    }
    const res = importParsedQuickData(parsedGedPreview, {
      autoLayout: 'genogram',
      createAffiliationGroups: false,
    });
    setStatusMsg({
      type: 'ok',
      text: `GEDCOMから人物 ${res.addedNodes}件、家族関係 ${res.addedEdges}件 を取り込みました。`,
    });
    setTimeout(onClose, 650);
  };

  const handleFileUpload = async (file: File) => {
    setStatusMsg(null);
    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith('.png')) {
        const buf = await file.arrayBuffer();
        const proj = extractProjectFromPngBuffer(buf);
        if (proj) {
          importProjectJson(proj);
          setStatusMsg({ type: 'ok', text: `PNG画像から「${proj.name}」を復元しました。` });
          setTimeout(onClose, 650);
        } else {
          setStatusMsg({
            type: 'err',
            text: 'このPNG画像にはBondWeaverの編集データが埋め込まれていません。',
          });
        }
      } else if (lower.endsWith('.svg')) {
        const text = await file.text();
        const proj = extractProjectFromSvgString(text);
        if (proj) {
          importProjectJson(proj);
          setStatusMsg({ type: 'ok', text: `SVG画像から「${proj.name}」を復元しました。` });
          setTimeout(onClose, 650);
        } else {
          setStatusMsg({
            type: 'err',
            text: 'このSVG画像にはBondWeaverの編集データが埋め込まれていません。',
          });
        }
      } else if (lower.endsWith('.json')) {
        const text = await file.text();
        const proj = parseImportedProjectJson(text);
        if (proj) {
          importProjectJson(proj);
          setStatusMsg({ type: 'ok', text: `JSONから「${proj.name}」を読み込みました。` });
          setTimeout(onClose, 650);
        } else {
          setStatusMsg({ type: 'err', text: 'BondWeaver形式のJSONとして読み込めませんでした。' });
        }
      } else if (lower.endsWith('.csv')) {
        setCsvText(await file.text());
        setTab('csv');
      } else if (lower.endsWith('.ged')) {
        setGedText(await file.text());
        setTab('gedcom');
      } else {
        setStatusMsg({ type: 'err', text: '対応していないファイル形式です（PNG / SVG / JSON / CSV / GED）。' });
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'ファイルの読み込みに失敗しました。' });
    }
  };

  const tabBtnCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
      active
        ? 'bg-indigo-600 text-white shadow-sm'
        : isLight
        ? 'text-slate-600 hover:bg-slate-200/80'
        : 'text-slate-300 hover:bg-slate-800'
    }`;

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div
        className={`flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border shadow-2xl ${palette.modalBgClass}`}
      >
        <div
          className={`flex items-center justify-between border-b px-5 py-3.5 ${palette.panelBorderClass}`}
        >
          <div>
            <h2 className="text-base font-bold">
              一括入力・インポート（D2風テキスト / CSV / GEDCOM / 埋め込み画像）
            </h2>
            <p className="text-xs text-slate-400">
              テキストや外部データから相関図・家系図を一括生成したり、書き出したPNG/SVGから再編集できます
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-500/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* タブ切替 */}
        <div
          className={`flex flex-wrap gap-1.5 border-b px-5 py-2.5 ${palette.panelBorderClass}`}
        >
          <button type="button" onClick={() => setTab('text')} className={tabBtnCls(tab === 'text')}>
            <Sparkles className="h-3.5 w-3.5" />
            テキスト一括入力 (D2風)
          </button>
          <button type="button" onClick={() => setTab('csv')} className={tabBtnCls(tab === 'csv')}>
            <FileSpreadsheet className="h-3.5 w-3.5" />
            CSV 取込
          </button>
          <button type="button" onClick={() => setTab('gedcom')} className={tabBtnCls(tab === 'gedcom')}>
            <GitFork className="h-3.5 w-3.5" />
            GEDCOM (.ged)
          </button>
          <button type="button" onClick={() => setTab('image')} className={tabBtnCls(tab === 'image')}>
            <ImageIcon className="h-3.5 w-3.5" />
            PNG/SVGから再編集・JSON
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {statusMsg && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 font-semibold ${
                statusMsg.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-500'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg.text}</span>
            </div>
          )}

          {tab === 'text' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  記法例: <code className="font-mono">陣営.A &lt;-&gt; 陣営.B: ラベル [strong, 5]</code> ／ 非対称: <code className="font-mono">A -&gt; B: 好き / 警戒</code>
                </span>
                <button
                  type="button"
                  onClick={() => setQuickText(SAMPLE_QUICK_TEXT)}
                  className="text-[11px] font-semibold text-indigo-500 hover:underline"
                >
                  サンプルを復元
                </button>
              </div>
              <textarea
                rows={10}
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                className={`w-full rounded-xl border p-3 font-mono text-xs leading-relaxed outline-none ${
                  isLight
                    ? 'border-slate-300 bg-slate-50 text-slate-800'
                    : 'border-slate-700 bg-slate-950 text-slate-100'
                }`}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createAffGroups}
                      onChange={(e) => setCreateAffGroups(e.target.checked)}
                    />
                    <span>陣営名からグループ枠を自動作成</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-slate-400">配置:</span>
                    <select
                      value={layoutMode}
                      onChange={(e) => setLayoutMode(e.target.value as typeof layoutMode)}
                      className={`rounded-lg border px-2 py-1 text-[11px] outline-none ${
                        isLight
                          ? 'border-slate-300 bg-white text-slate-800'
                          : 'border-slate-700 bg-slate-900 text-slate-200'
                      }`}
                    >
                      <option value="force">力学レイアウト</option>
                      <option value="affiliation">陣営・所属別</option>
                      <option value="genogram">家系図（世代別）</option>
                      <option value="none">自動整列しない</option>
                    </select>
                  </label>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-slate-400">
                    検出: 人物等 {parsedTextPreview.nodes.length}件 / 関係 {parsedTextPreview.edges.length}件
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyQuickText}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    現在のボードに一括生成
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'csv' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  ノード表（name, role, affiliation...）またはエッジ表（source, target, label, strength...）を自動判別します
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCsvText(SAMPLE_CSV_EDGES)}
                    className="text-[11px] font-semibold text-indigo-500 hover:underline"
                  >
                    サンプルCSV挿入
                  </button>
                  <label className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 px-2.5 py-1 text-[11px] font-semibold text-indigo-500 hover:bg-indigo-500/10">
                    <Upload className="h-3 w-3" />
                    .csv選択
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUpload(f);
                      }}
                    />
                  </label>
                </div>
              </div>
              <textarea
                rows={10}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="CSVの内容を貼り付けるか、上のボタンから .csv ファイルを選択してください"
                className={`w-full rounded-xl border p-3 font-mono text-xs leading-relaxed outline-none ${
                  isLight
                    ? 'border-slate-300 bg-slate-50 text-slate-800'
                    : 'border-slate-700 bg-slate-950 text-slate-100'
                }`}
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  検出: ノード {parsedCsvPreview.nodes.length}件 / 関係 {parsedCsvPreview.edges.length}件
                </span>
                <button
                  type="button"
                  onClick={handleApplyCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                >
                  <Upload className="h-3.5 w-3.5" />
                  CSVを取り込む
                </button>
              </div>
            </div>
          )}

          {tab === 'gedcom' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  国際標準の家系図形式 GEDCOM 5.5.1 (.ged) を読み込み、世代・性別・故人・婚姻/親子関係を自動配置します
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setGedText(SAMPLE_GEDCOM)}
                    className="text-[11px] font-semibold text-indigo-500 hover:underline"
                  >
                    サンプルGEDCOM挿入
                  </button>
                  <label className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-amber-500/40 px-2.5 py-1 text-[11px] font-semibold text-amber-500 hover:bg-amber-500/10">
                    <Upload className="h-3 w-3" />
                    .ged選択
                    <input
                      type="file"
                      accept=".ged,.gedcom,text/plain"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUpload(f);
                      }}
                    />
                  </label>
                </div>
              </div>
              <textarea
                rows={10}
                value={gedText}
                onChange={(e) => setGedText(e.target.value)}
                placeholder="GEDCOM (.ged) の内容を貼り付けるか、ファイルを選択してください"
                className={`w-full rounded-xl border p-3 font-mono text-xs leading-relaxed outline-none ${
                  isLight
                    ? 'border-slate-300 bg-slate-50 text-slate-800'
                    : 'border-slate-700 bg-slate-950 text-slate-100'
                }`}
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  検出: 人物 {parsedGedPreview.nodes.length}件 / 家族関係 {parsedGedPreview.edges.length}件
                </span>
                <button
                  type="button"
                  onClick={handleApplyGedcom}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 transition"
                >
                  <GitFork className="h-3.5 w-3.5" />
                  家系図として取り込む
                </button>
              </div>
            </div>
          )}

          {tab === 'image' && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFileUpload(f);
                }}
                className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-10 text-center ${
                  isLight
                    ? 'border-indigo-300 bg-indigo-50/50'
                    : 'border-indigo-500/40 bg-indigo-950/25'
                }`}
              >
                <ImageIcon className="h-10 w-10 text-indigo-500" />
                <div className="space-y-1">
                  <div className="text-sm font-bold">
                    BondWeaverで書き出した PNG / SVG 画像、または JSON をドロップ
                  </div>
                  <p className="text-[11px] text-slate-400">
                    「プロジェクトデータを画像に埋め込む」ON で書き出した画像から、そのまま再編集できます（キャンバス上への直接ドロップにも対応）
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition">
                  <Upload className="h-3.5 w-3.5" />
                  ファイルを選択（PNG / SVG / JSON）
                  <input
                    type="file"
                    accept=".png,.svg,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
