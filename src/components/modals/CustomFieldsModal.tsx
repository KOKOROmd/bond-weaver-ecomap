import React, { useState } from 'react';
import { X, Plus, Trash2, Eye, EyeOff, Sparkles } from 'lucide-react';
import { useEcoMapStore } from '../../store/useEcoMapStore';
import { ECO_PRESET_META } from '../../data/presets';
import { UI_THEMES } from '../../utils/colors';
import type { CustomFieldType, EcoProjectPreset } from '../../types/ecomap';

interface CustomFieldsModalProps {
  onClose: () => void;
}

export const CustomFieldsModal: React.FC<CustomFieldsModalProps> = ({
  onClose,
}) => {
  const uiTheme = useEcoMapStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];
  const isLight = palette.isLight;

  const project = useEcoMapStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const addCustomField = useEcoMapStore((s) => s.addCustomField);
  const updateCustomField = useEcoMapStore((s) => s.updateCustomField);
  const removeCustomField = useEcoMapStore((s) => s.removeCustomField);
  const applyPresetCustomFields = useEcoMapStore(
    (s) => s.applyPresetCustomFields
  );

  const [name, setName] = useState('');
  const [type, setType] = useState<CustomFieldType>('text');
  const [optionsText, setOptionsText] = useState('味方, 中立, 敵対');
  const [placeholder, setPlaceholder] = useState('');
  const [showOnCard, setShowOnCard] = useState(true);

  const handleAdd = () => {
    if (!name.trim()) return;
    addCustomField({
      name: name.trim(),
      type,
      options:
        type === 'select'
          ? optionsText
              .split(/[,、]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      placeholder: placeholder.trim() || undefined,
      showOnCard,
    });
    setName('');
    setPlaceholder('');
  };

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div
        className={`flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border shadow-2xl ${palette.modalBgClass}`}
      >
        <div
          className={`flex items-center justify-between border-b px-5 py-3.5 ${palette.panelBorderClass}`}
        >
          <div>
            <h2 className="text-base font-bold">
              キャラクター・要素のカスタム設定項目
            </h2>
            <p className="text-xs text-slate-400">
              好感度・能力・口調・秘匿HO・支援区分など、作品や用途に合わせた項目を追加できます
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
          {/* プリセット一括適用 */}
          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              isLight ? 'border-slate-200 bg-slate-50/80' : 'border-slate-800 bg-slate-950/70'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold text-indigo-500">
              <Sparkles className="h-3.5 w-3.5" />
              <span>用途プリセットの項目を追加適用</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(ECO_PRESET_META) as EcoProjectPreset[]).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyPresetCustomFields(key)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400 hover:bg-indigo-50'
                        : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-indigo-400 hover:bg-indigo-600/20'
                    }`}
                  >
                    + {ECO_PRESET_META[key].label}
                  </button>
                )
              )}
            </div>
          </div>

          {/* 現在の項目リスト */}
          <div className="space-y-2">
            <div className="font-bold opacity-80">
              登録済みの項目 ({project.customFields.length})
            </div>
            {project.customFields.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-500/40 p-4 text-center text-slate-500">
                まだカスタム項目はありません
              </div>
            ) : (
              project.customFields.map((cf) => (
                <div
                  key={cf.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                    isLight ? 'border-slate-200 bg-white/80' : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{cf.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          isLight ? 'bg-slate-200 text-slate-700' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {cf.type}
                      </span>
                    </div>
                    {cf.options && cf.options.length > 0 && (
                      <div className="mt-0.5 text-[10.5px] text-slate-400">
                        選択肢: {cf.options.join(' / ')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateCustomField(cf.id, { showOnCard: !cf.showOnCard })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition ${
                        cf.showOnCard
                          ? isLight
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : isLight
                          ? 'border-slate-300 bg-slate-100 text-slate-500'
                          : 'border-slate-700 bg-slate-800 text-slate-400'
                      }`}
                    >
                      {cf.showOnCard ? (
                        <>
                          <Eye className="h-3 w-3" />
                          カード表示
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" />
                          詳細のみ
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCustomField(cf.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* 新規追加フォーム */}
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              isLight
                ? 'border-indigo-200 bg-indigo-50/60'
                : 'border-indigo-500/30 bg-indigo-950/20'
            }`}
          >
            <div className="font-bold text-indigo-500">新しい項目を追加</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="項目名（例: 好感度 / 武器 / 口調）"
                className={`rounded-lg border px-3 py-1.5 text-xs outline-none focus:border-indigo-400 ${
                  isLight ? 'border-slate-300 bg-white text-slate-800' : 'border-slate-700 bg-slate-950 text-white'
                }`}
              />
              <select
                value={type}
                onChange={(e) => setType(e.target.value as CustomFieldType)}
                className={`rounded-lg border px-3 py-1.5 text-xs outline-none ${
                  isLight ? 'border-slate-300 bg-white text-slate-800' : 'border-slate-700 bg-slate-950 text-white'
                }`}
              >
                <option value="text">テキスト（自由入力）</option>
                <option value="number">数値（好感度・レベル等）</option>
                <option value="boolean">フラグ（ON / OFF）</option>
                <option value="select">セレクト（選択肢）</option>
              </select>
            </div>

            {type === 'select' ? (
              <input
                type="text"
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                placeholder="選択肢をカンマ区切りで入力（例: 味方, 中立, 敵対）"
                className={`w-full rounded-lg border px-3 py-1.5 text-xs outline-none ${
                  isLight ? 'border-slate-300 bg-white text-slate-800' : 'border-slate-700 bg-slate-950 text-white'
                }`}
              />
            ) : (
              <input
                type="text"
                value={placeholder}
                onChange={(e) => setPlaceholder(e.target.value)}
                placeholder="入力欄のヒント（任意）"
                className={`w-full rounded-lg border px-3 py-1.5 text-xs outline-none ${
                  isLight ? 'border-slate-300 bg-white text-slate-800' : 'border-slate-700 bg-slate-950 text-white'
                }`}
              />
            )}

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showOnCard}
                  onChange={(e) => setShowOnCard(e.target.checked)}
                />
                <span>ノードカードの表面にバッジ表示する</span>
              </label>

              <button
                type="button"
                onClick={handleAdd}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                追加する
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
