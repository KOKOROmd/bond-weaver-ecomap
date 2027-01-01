import React, { useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { LeftSidebar } from './components/sidebar/LeftSidebar';
import { TopToolbar } from './components/toolbar/TopToolbar';
import { EcoMapCanvas } from './components/canvas/EcoMapCanvas';
import { RightInspector } from './components/inspector/RightInspector';
import { CustomFieldsModal } from './components/modals/CustomFieldsModal';
import { RelationMatrixModal } from './components/modals/RelationMatrixModal';
import { ExportModal } from './components/modals/ExportModal';
import { useEcoMapStore } from './store/useEcoMapStore';
import { UI_THEMES } from './utils/colors';

export const App: React.FC = () => {
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const [showCustomFields, setShowCustomFields] = useState(false);
  const [showMatrix, setShowMatrix] = useState(false);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [showExport, setShowExport] = useState(false);

  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  return (
    <ReactFlowProvider>
      <div
        data-ui-theme={uiTheme}
        style={{ backgroundColor: palette.canvasBgHex }}
        className={`flex h-screen w-screen overflow-hidden ${
          palette.isLight ? 'text-slate-800' : 'text-slate-100'
        }`}
      >
        {/* 左：プロジェクト切替・複数マップ一覧 / キャラクター名簿マスター */}
        {showLeft && <LeftSidebar onOpenMatrix={() => setShowMatrix(true)} />}

        {/* 中央：ツールバー＋エコマップキャンバス */}
        <div className="flex min-w-0 flex-1 flex-col h-full">
          <TopToolbar
            onToggleLeft={() => setShowLeft((v) => !v)}
            onToggleRight={() => setShowRight((v) => !v)}
            onOpenCustomFields={() => setShowCustomFields(true)}
            onOpenExport={() => setShowExport(true)}
          />
          <EcoMapCanvas canvasWrapperRef={canvasWrapperRef} />
        </div>

        {/* 右：選択キャラクター設定・関係性詳細・マップ設定インスペクタ */}
        {showRight && <RightInspector onOpenCustomFields={() => setShowCustomFields(true)} />}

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
      </div>
    </ReactFlowProvider>
  );
};

export default App;
