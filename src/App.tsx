import React, { useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { AlertTriangle, Download, X } from 'lucide-react';
import { LeftSidebar } from './components/sidebar/LeftSidebar';
import { TopToolbar } from './components/toolbar/TopToolbar';
import { EcoMapCanvas } from './components/canvas/EcoMapCanvas';
import { RightInspector } from './components/inspector/RightInspector';
import { CustomFieldsModal } from './components/modals/CustomFieldsModal';
import { RelationMatrixModal } from './components/modals/RelationMatrixModal';
import { ExportModal } from './components/modals/ExportModal';
import { ImportQuickModal } from './components/modals/ImportQuickModal';
import { useEcoMapStore } from './store/useEcoMapStore';
import { UI_THEMES } from './utils/colors';
import { createExportJsonString, downloadTextFile } from './utils/exporters';

const PANEL_STATE_KEY = 'bondweaver_panel_state_v1';

function loadPanelState(): { left: boolean; right: boolean } {
  try {
    const raw = localStorage.getItem(PANEL_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { left?: unknown; right?: unknown };
      return {
        left: typeof parsed.left === 'boolean' ? parsed.left : true,
        right: typeof parsed.right === 'boolean' ? parsed.right : true,
      };
    }
  } catch {
    // ignore
  }
  return { left: true, right: true };
}

export const App: React.FC = () => {
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const [showCustomFields, setShowCustomFields] = useState(false);
  const [showMatrix, setShowMatrix] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showQuickImport, setShowQuickImport] = useState(false);

  const initialPanels = useRef(loadPanelState()).current;
  const [showLeft, setShowLeft] = useState(initialPanels.left);
  const [showRight, setShowRight] = useState(initialPanels.right);

  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const sketchStyle = useEcoMapStore((s) => s.sketchStyle);
  const storageError = useEcoMapStore((s) => s.storageError);
  const clearStorageError = useEcoMapStore((s) => s.clearStorageError);
  const getActiveProject = useEcoMapStore((s) => s.getActiveProject);
  const palette = UI_THEMES[uiTheme];

  // 左右パネルの開閉状態を保存
  useEffect(() => {
    try {
      localStorage.setItem(
        PANEL_STATE_KEY,
        JSON.stringify({ left: showLeft, right: showRight })
      );
    } catch {
      // ignore
    }
  }, [showLeft, showRight]);

  // Esc キーで開いているモーダルを閉じる
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showQuickImport) {
        e.preventDefault();
        setShowQuickImport(false);
      } else if (showExport) {
        e.preventDefault();
        setShowExport(false);
      } else if (showMatrix) {
        e.preventDefault();
        setShowMatrix(false);
      } else if (showCustomFields) {
        e.preventDefault();
        setShowCustomFields(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showQuickImport, showExport, showMatrix, showCustomFields]);

  const handleEmergencyJsonExport = () => {
    const proj = getActiveProject();
    const safeName =
      proj.name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'ecomap';
    downloadTextFile(
      `${safeName}.ecomap.json`,
      createExportJsonString(proj),
      'application/json;charset=utf-8'
    );
  };

  return (
    <ReactFlowProvider>
      <div
        data-ui-theme={uiTheme}
        data-sketch-style={sketchStyle ? 'true' : 'false'}
        style={{ backgroundColor: palette.canvasBgHex }}
        className={`flex h-screen w-screen overflow-hidden ${
          palette.isLight ? 'text-slate-800' : 'text-slate-100'
        }`}
      >
        {/* 左：プロジェクト切替・複数マップ一覧 / キャラクター名簿マスター */}
        {showLeft && <LeftSidebar onOpenMatrix={() => setShowMatrix(true)} />}

        {/* 中央：ツールバー＋保存警告バナー＋エコマップキャンバス */}
        <div className="flex min-w-0 flex-1 flex-col h-full">
          <TopToolbar
            onToggleLeft={() => setShowLeft((v) => !v)}
            onToggleRight={() => setShowRight((v) => !v)}
            onOpenCustomFields={() => setShowCustomFields(true)}
            onOpenExport={() => setShowExport(true)}
            onOpenQuickImport={() => setShowQuickImport(true)}
          />

          {storageError && (
            <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/50 bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{storageError}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleEmergencyJsonExport}
                  className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 transition"
                >
                  <Download className="h-3 w-3" />
                  JSONで書き出す
                </button>
                <button
                  type="button"
                  onClick={clearStorageError}
                  title="警告を閉じる"
                  className="rounded p-1 text-white/80 hover:bg-rose-700 hover:text-white transition"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          <EcoMapCanvas
            canvasWrapperRef={canvasWrapperRef}
            showRight={showRight}
            onOpenRight={() => setShowRight(true)}
          />
        </div>

        {/* 右：選択キャラクター設定・関係性詳細・マップ設定インスペクタ */}
        {showRight && (
          <RightInspector onOpenCustomFields={() => setShowCustomFields(true)} />
        )}

        {/* モーダル群 */}
        {showCustomFields && (
          <CustomFieldsModal onClose={() => setShowCustomFields(false)} />
        )}
        {showMatrix && (
          <RelationMatrixModal onClose={() => setShowMatrix(false)} />
        )}
        {showExport && (
          <ExportModal
            canvasWrapperRef={canvasWrapperRef}
            onClose={() => setShowExport(false)}
          />
        )}
        {showQuickImport && (
          <ImportQuickModal onClose={() => setShowQuickImport(false)} />
        )}
      </div>
    </ReactFlowProvider>
  );
};

export default App;
