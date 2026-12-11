export type ThemeMode = 'light' | 'warm' | 'dark';
export type SidebarStyle = 'midnight' | 'light' | 'accent';
export type RadiusStyle = 'sharp' | 'balanced' | 'soft';
export type FontScale = 'standard' | 'large';

export interface AppThemeConfig {
  mode: ThemeMode;
  accentPresetId: string;
  customAccentHex: string;
  sidebarStyle: SidebarStyle;
  radiusStyle: RadiusStyle;
  fontScale: FontScale;
}

export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'emerald', label: 'Emerald', hex: '#047857' },
  { id: 'ocean', label: 'Ocean Blue', hex: '#1d4ed8' },
  { id: 'indigo', label: 'Royal Indigo', hex: '#4338ca' },
  { id: 'teal', label: 'Deep Teal', hex: '#0f766e' },
  { id: 'amber', label: 'Amber Gold', hex: '#b45309' },
  { id: 'crimson', label: 'Crimson', hex: '#be123c' },
];

export const DEFAULT_THEME_CONFIG: AppThemeConfig = {
  mode: 'light',
  accentPresetId: 'emerald',
  customAccentHex: '#047857',
  sidebarStyle: 'midnight',
  radiusStyle: 'balanced',
  fontScale: 'standard',
};

export const THEME_STORAGE_KEY = 'heebaws_theme_v1';

export function normalizeHex(hex: string, fallback = '#047857'): string {
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = cleaned[1];
    const g = cleaned[2];
    const b = cleaned[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const valid = normalizeHex(hex);
  return {
    r: parseInt(valid.slice(1, 3), 16),
    g: parseInt(valid.slice(3, 5), 16),
    b: parseInt(valid.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

export interface AccentScale {
  50: string;
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
}

export function buildAccentScale(baseHex: string): AccentScale {
  const base = normalizeHex(baseHex);
  return {
    50: mixHex(base, '#ffffff', 0.93),
    100: mixHex(base, '#ffffff', 0.84),
    200: mixHex(base, '#ffffff', 0.68),
    300: mixHex(base, '#ffffff', 0.48),
    400: mixHex(base, '#ffffff', 0.25),
    500: mixHex(base, '#ffffff', 0.1),
    600: base,
    700: base,
    800: mixHex(base, '#000000', 0.18),
    900: mixHex(base, '#000000', 0.34),
  };
}

export function resolveAccentHex(config: AppThemeConfig): string {
  if (config.accentPresetId === 'custom') {
    return normalizeHex(config.customAccentHex);
  }
  const found = ACCENT_PRESETS.find((p) => p.id === config.accentPresetId);
  return found ? found.hex : normalizeHex(config.customAccentHex);
}

export function loadSavedTheme(): AppThemeConfig {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AppThemeConfig>;
    return {
      mode: parsed.mode === 'dark' || parsed.mode === 'warm' || parsed.mode === 'light'
        ? parsed.mode
        : DEFAULT_THEME_CONFIG.mode,
      accentPresetId: typeof parsed.accentPresetId === 'string'
        ? parsed.accentPresetId
        : DEFAULT_THEME_CONFIG.accentPresetId,
      customAccentHex: typeof parsed.customAccentHex === 'string'
        ? normalizeHex(parsed.customAccentHex)
        : DEFAULT_THEME_CONFIG.customAccentHex,
      sidebarStyle:
        parsed.sidebarStyle === 'midnight' ||
        parsed.sidebarStyle === 'light' ||
        parsed.sidebarStyle === 'accent'
          ? parsed.sidebarStyle
          : DEFAULT_THEME_CONFIG.sidebarStyle,
      radiusStyle:
        parsed.radiusStyle === 'sharp' ||
        parsed.radiusStyle === 'balanced' ||
        parsed.radiusStyle === 'soft'
          ? parsed.radiusStyle
          : DEFAULT_THEME_CONFIG.radiusStyle,
      fontScale: parsed.fontScale === 'large' ? 'large' : 'standard',
    };
  } catch {
    return DEFAULT_THEME_CONFIG;
  }
}

export function saveThemeConfig(config: AppThemeConfig): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore quota errors
  }
}

export function applyThemeToDocument(config: AppThemeConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const accentHex = resolveAccentHex(config);
  const scale = buildAccentScale(accentHex);

  root.setAttribute('data-theme-mode', config.mode);
  root.setAttribute('data-sidebar', config.sidebarStyle);
  root.setAttribute('data-radius', config.radiusStyle);
  root.setAttribute('data-font-scale', config.fontScale);

  for (const [shade, value] of Object.entries(scale)) {
    root.style.setProperty(`--hb-accent-${shade}`, value);
  }
}
