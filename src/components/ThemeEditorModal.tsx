import React from 'react';
import { Check, Moon, Palette, RotateCcw, Sun, X } from 'lucide-react';
import {
  ACCENT_PRESETS,
  DEFAULT_THEME_CONFIG,
  resolveAccentHex,
  type AppThemeConfig,
  type FontScale,
  type RadiusStyle,
  type SidebarStyle,
  type ThemeMode,
} from '../utils/theme';

interface ThemeEditorModalProps {
  open: boolean;
  theme: AppThemeConfig;
  onChange: (next: AppThemeConfig) => void;
  onClose: () => void;
}

export function ThemeEditorModal({
  open,
  theme,
  onChange,
  onClose,
}: ThemeEditorModalProps) {
  if (!open) return null;

  const activeHex = resolveAccentHex(theme);

  const update = (patch: Partial<AppThemeConfig>) => {
    onChange({ ...theme, ...patch });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Theme Editor"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Customize App Theme
              </h2>
              <p className="text-xs text-slate-500">
                Changes apply live and save automatically for your device.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme editor"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Appearance Mode */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2.5">
              Appearance Mode
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {([
                { id: 'light', label: 'Light', icon: <Sun className="w-4 h-4" /> },
                { id: 'warm', label: 'Warm Paper', icon: <Palette className="w-4 h-4" /> },
                { id: 'dark', label: 'Dark', icon: <Moon className="w-4 h-4" /> },
              ] as Array<{ id: ThemeMode; label: string; icon: React.ReactNode }>).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => update({ mode: item.id })}
                  aria-pressed={theme.mode === item.id}
                  className={`py-2.5 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                    theme.mode === item.id
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Brand Accent Color */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-xs font-semibold text-slate-700">
                Accent Color
              </p>
              <span className="text-xs font-mono text-slate-500 uppercase">
                {activeHex}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {ACCENT_PRESETS.map((preset) => {
                const selected = theme.accentPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => update({ accentPresetId: preset.id })}
                    aria-label={`Accent ${preset.label}`}
                    aria-pressed={selected}
                    className={`p-2 rounded-lg border text-center transition-colors flex flex-col items-center gap-1.5 ${
                      selected
                        ? 'border-emerald-700 bg-emerald-50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center text-white"
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span className="text-[11px] font-medium text-slate-700 truncate w-full">
                      {preset.label.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
              <label
                htmlFor="theme-custom-color"
                className="text-xs font-medium text-slate-700"
              >
                Or pick any custom color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="theme-custom-color"
                  type="color"
                  value={activeHex}
                  onChange={(e) =>
                    update({
                      accentPresetId: 'custom',
                      customAccentHex: e.target.value,
                    })
                  }
                  className="w-9 h-7 p-0.5 rounded border border-slate-300 cursor-pointer bg-white"
                />
                <span className="text-xs font-mono text-slate-600 uppercase">
                  {theme.accentPresetId === 'custom' ? 'Custom' : 'Preset'}
                </span>
              </div>
            </div>
          </div>

          {/* Sidebar Style & Corner Style */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Sidebar Style
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'midnight', label: 'Dark' },
                  { id: 'light', label: 'Light' },
                  { id: 'accent', label: 'Brand' },
                ] as Array<{ id: SidebarStyle; label: string }>).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => update({ sidebarStyle: s.id })}
                    aria-pressed={theme.sidebarStyle === s.id}
                    className={`py-2 px-2 rounded-lg border text-xs font-medium transition-colors ${
                      theme.sidebarStyle === s.id
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Corner Style
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'sharp', label: 'Sharp' },
                  { id: 'balanced', label: 'Balanced' },
                  { id: 'soft', label: 'Soft' },
                ] as Array<{ id: RadiusStyle; label: string }>).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => update({ radiusStyle: r.id })}
                    aria-pressed={theme.radiusStyle === r.id}
                    className={`py-2 px-2 rounded-lg border text-xs font-medium transition-colors ${
                      theme.radiusStyle === r.id
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Text Size */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">
              Text Size
            </p>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'standard', label: 'Standard Text' },
                { id: 'large', label: 'Large & Easy Read' },
              ] as Array<{ id: FontScale; label: string }>).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => update({ fontScale: f.id })}
                  aria-pressed={theme.fontScale === f.id}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                    theme.fontScale === f.id
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_THEME_CONFIG)}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
