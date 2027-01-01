import React, { useMemo, useState } from 'react';
import {
  X,
  FileText,
  Image as ImageIcon,
  FileJson,
  Copy,
  Check,
  Download,
} from 'lucide-react';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import { UI_THEMES } from '../../utils/colors';
import {
  createExportJsonString,
  downloadTextFile,
  exportBoardAsImage,
  generateProjectMarkdown,
} from '../../utils/exporters';
import {
  generateBoardD2,
  generateBoardDot,
  generateEdgesCsv,
  generateGedcom,
  generateNodesCsv,
  generateObsidianCanvasJson,
} from '../../utils/formats';

interface ExportModalProps {
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
}

type TextExportFormat =
  | 'markdown'
  | 'dot'
  | 'd2'
  | 'canvas'
  | 'csv_nodes'
  | 'csv_edges'
  | 'gedcom';

const FORMAT_TABS: {
  id: TextExportFormat;
  label: string;
  ext: string;
  mime: string;
}[] = [
  { id: 'markdown', label: 'Markdown / Mermaid', ext: '.md', mime: 'text/markdown;charset=utf-8' },
  { id: 'dot', label: 'Graphviz (DOT)', ext: '.dot', mime: 'text/vnd.graphviz;charset=utf-8' },
  { id: 'd2', label: 'D2', ext: '.d2', mime: 'text/plain;charset=utf-8' },
  { id: 'canvas', label: 'Obsidian (.canvas)', ext: '.canvas', mime: 'application/json;charset=utf-8' },
  { id: 'csv_nodes', label: 'CSV (ノード表)', ext: '_nodes.csv', mime: 'text/csv;charset=utf-8' },
  { id: 'csv_edges', label: 'CSV (関係表)', ext: '_edges.csv', mime: 'text/csv;charset=utf-8' },
  { id: 'gedcom', label: 'GEDCOM (.ged)', ext: '.ged', mime: 'text/plain;charset=utf-8' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  canvasWrapperRef,
  onClose,
}) => {
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];
  const isLight = palette.isLight;
  const project = useEcoMapStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const [textFormat, setTextFormat] = useState<TextExportFormat>('markdown');
  const [mdScope, setMdScope] = useState<'active' | 'all'>('all');
  const [includeMermaid, setIncludeMermaid] = useState(true);
  const [includeCharacterSheet, setIncludeCharacterSheet] = useState(true);
  const [includeLegend, setIncludeLegend] = useState(true);
  const [embedProjectInImage, setEmbedProjectInImage] = useState(true);
  const [copied, setCopied] = useState(false);
  const [exportingImg, setExportingImg] = useState<'png' | 'svg' | null>(null);
  const [imgError, setImgError] = useState<string | null>(null);
  const setIsExporting = useEcoMapStore((s) => s.setIsExporting);

  const textPreview = useMemo(() => {
    switch (textFormat) {
      case 'markdown':
        return generateProjectMarkdown(
          project,
          mdScope,
          includeMermaid,
          includeCharacterSheet
        );
      case 'dot':
        return generateBoardDot(project, board);
      case 'd2':
        return generateBoardD2(project, board);
      case 'canvas':
        return generateObsidianCanvasJson(project, board);
      case 'csv_nodes':
        return generateNodesCsv(project, board);
      case 'csv_edges':
        return generateEdgesCsv(project, board);
      case 'gedcom':
        return generateGedcom(project, board);
    }
  }, [
    textFormat,
    project,
    board,
    mdScope,
    includeMermaid,
    includeCharacterSheet,
  ]);

  const activeFormatMeta =
    FORMAT_TABS.find((t) => t.id === textFormat) ?? FORMAT_TABS[0];

  const safeFilename = (text: string) =>
    text.replace(/[\\/:*?"<>|]/g, '_').trim() || 'ecomap';

  const handleCopyText = async () => {
    await navigator.clipboard.writeText(textPreview);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleImageExport = async (format: 'png' | 'svg') => {
    if (!canvasWrapperRef.current) return;
    setImgError(null);
    setExportingImg(format);
    setIsExporting(true);
    try {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      await exportBoardAsImage(
        canvasWrapperRef.current,
        board.nodes,
        `${safeFilename(project.name)}_${safeFilename(board.name)}`,
        format,
        UI_THEMES[uiTheme].canvasBgHex,
        {
          edges: board.edges,
          includeLegend,
          isLight,
          embedProject: embedProjectInImage ? project : undefined,
        }
      );
    } catch (e) {
      setImgError(
        e instanceof Error ? e.message : '画像の書き出しに失敗しました。'
      );
    } finally {
      setIsExporting(false);
      setExportingImg(null);
    }
  };

  const handleJsonExport = () => {
    const json = createExportJsonString(project);
    downloadTextFile(
      `${safeFilename(project.name)}.ecomap.json`,
      json,
      'application/json;charset=utf-8'
    );
  };

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div
        className={`flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border shadow-2xl ${palette.modalBgClass}`}
      >
        <div
          className={`flex items-center justify-between border-b px-5 py-3.5 ${palette.panelBorderClass}`}
        >
          <div>
            <h2 className="text-base font-bold">
              書き出し・共有（画像 / DOT / D2 / Obsidian Canvas / CSV / GEDCOM / JSON）
            </h2>
            <p className="text-xs text-slate-400">
              再編集データ埋め込み対応の画像（PNG/SVG）や、Mermaid以外の各種外部ツール向けフォーマットで書き出せます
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

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* 画像 ＆ JSON */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div
              className={`rounded-xl border p-4 space-y-2.5 ${
                isLight ? 'border-slate-200 bg-white/70' : 'border-slate-800 bg-slate-950/80'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-emerald-500">
                <ImageIcon className="h-4 w-4" />
                <span>現在のマップを画像で保存</span>
              </div>
              <p className="text-[11px] text-slate-400">
                「{board.name}」全体を自動余白計算して高解像度出力します。
              </p>
              <div className="flex flex-col gap-1.5">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={includeLegend}
                    onChange={(e) => setIncludeLegend(e.target.checked)}
                  />
                  <span>使用中の関係・記号の凡例を画像に含める</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={embedProjectInImage}
                    onChange={(e) => setEmbedProjectInImage(e.target.checked)}
                  />
                  <span>編集データを画像に埋め込む（ドロップで再編集可能）</span>
                </label>
              </div>
              {imgError && (
                <div className="text-[11px] text-rose-500">{imgError}</div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={exportingImg !== null}
                  onClick={() => handleImageExport('png')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingImg === 'png' ? '生成中...' : 'PNG保存'}
                </button>
                <button
                  type="button"
                  disabled={exportingImg !== null}
                  onClick={() => handleImageExport('svg')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50 transition ${
                    isLight
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                  }`}
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingImg === 'svg' ? '生成中...' : 'SVG保存'}
                </button>
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 space-y-2.5 ${
                isLight ? 'border-slate-200 bg-white/70' : 'border-slate-800 bg-slate-950/80'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sky-500">
                <FileJson className="h-4 w-4" />
                <span>プロジェクトJSON保存（統合互換）</span>
              </div>
              <p className="text-[11px] text-slate-400">
                全キャラクター設定・複数マップ・カスタム項目をスキーマ付きJSONで保存。別端末や将来の統合ツールへ引き継げます。
              </p>
              <button
                type="button"
                onClick={handleJsonExport}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 transition"
              >
                <Download className="h-3.5 w-3.5" />
                JSONファイルをダウンロード
              </button>
            </div>
          </div>

          {/* 各種テキスト・外部フォーマット書き出し */}
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              isLight ? 'border-slate-200 bg-white/70' : 'border-slate-800 bg-slate-950/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-indigo-500">
                <FileText className="h-4 w-4" />
                <span>外部ツール・テキスト形式書き出し</span>
              </div>

              {textFormat === 'markdown' && (
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={mdScope}
                    onChange={(e) => setMdScope(e.target.value as 'active' | 'all')}
                    className={`rounded-lg border px-2 py-1 text-[11px] outline-none ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-700'
                        : 'border-slate-700 bg-slate-900 text-slate-200'
                    }`}
                  >
                    <option value="all">全マップ一括</option>
                    <option value="active">現在のマップのみ</option>
                  </select>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={includeMermaid}
                      onChange={(e) => setIncludeMermaid(e.target.checked)}
                    />
                    Mermaid図
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={includeCharacterSheet}
                      onChange={(e) => setIncludeCharacterSheet(e.target.checked)}
                    />
                    キャラ設定資料集
                  </label>
                </div>
              )}
            </div>

            {/* フォーマット切替タブ */}
            <div className="flex flex-wrap gap-1">
              {FORMAT_TABS.map((ft) => (
                <button
                  key={ft.id}
                  type="button"
                  onClick={() => setTextFormat(ft.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    textFormat === ft.id
                      ? 'bg-indigo-600 text-white'
                      : isLight
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {ft.label}
                </button>
              ))}
            </div>

            <textarea
              readOnly
              rows={12}
              value={textPreview}
              className={`w-full rounded-lg border p-3 font-mono text-[11px] leading-relaxed outline-none ${
                isLight
                  ? 'border-slate-200 bg-slate-50 text-slate-800'
                  : 'border-slate-800 bg-slate-900 text-slate-200'
              }`}
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCopyText}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  isLight
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    コピーしました
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    クリップボードにコピー
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${safeFilename(project.name)}_${safeFilename(board.name)}${activeFormatMeta.ext}`,
                    textPreview,
                    activeFormatMeta.mime
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition"
              >
                <Download className="h-3.5 w-3.5" />
                {activeFormatMeta.ext} 保存
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
