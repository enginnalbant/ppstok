export type ThemeModeToken = 'dark-graphite' | 'light';
export type AccentFamily = 'sapphire' | 'azure' | 'teal' | 'emerald' | 'amber' | 'coral' | 'violet' | 'cyan' | 'rose';
export type ContrastModeToken = 'standard' | 'high';
export type TransparencyModeToken = 'standard' | 'reduced';
export type MotionModeToken = 'standard' | 'reduced';
export type DensityToken = 'comfortable' | 'standard' | 'compact';

export interface SerializableThemeState {
  readonly schemaVersion: 1;
  readonly mode: ThemeModeToken;
  readonly accent: AccentFamily;
  readonly contrast: ContrastModeToken;
  readonly transparency: TransparencyModeToken;
  readonly density: DensityToken;
  readonly motion: MotionModeToken;
}

export const DEFAULT_THEME_STATE: SerializableThemeState = {
  schemaVersion: 1,
  mode: 'dark-graphite',
  accent: 'sapphire',
  contrast: 'standard',
  transparency: 'standard',
  density: 'standard',
  motion: 'standard'
};

export const SPACING_SCALE_PX: readonly number[] = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96];

export const SEMANTIC_CONTRAST_PAIRS: Readonly<Record<ThemeModeToken, readonly { name: string; fgHex: string; bgHex: string; minRatio: number }[]>> = {
  'dark-graphite': [
    { name: 'primary-on-canvas', fgHex: '#f1f5f9', bgHex: '#0f141e', minRatio: 4.5 },
    { name: 'primary-on-surface1', fgHex: '#f1f5f9', bgHex: '#171e2b', minRatio: 4.5 },
    { name: 'secondary-on-surface1', fgHex: '#cbd5e1', bgHex: '#171e2b', minRatio: 4.5 },
    { name: 'accent-fg-on-accent', fgHex: '#ffffff', bgHex: '#2563eb', minRatio: 4.5 }
  ],
  light: [
    { name: 'primary-on-canvas', fgHex: '#0f172a', bgHex: '#eef2f7', minRatio: 4.5 },
    { name: 'primary-on-surface1', fgHex: '#0f172a', bgHex: '#ffffff', minRatio: 4.5 },
    { name: 'secondary-on-surface1', fgHex: '#334155', bgHex: '#ffffff', minRatio: 4.5 },
    { name: 'accent-fg-on-accent', fgHex: '#ffffff', bgHex: '#2563eb', minRatio: 4.5 }
  ]
};

export const ACCENT_PALETTE_ROLES: Readonly<Record<AccentFamily, { srgb: string; oklch: string; role: string }>> = {
  sapphire: { srgb: '#2563eb', oklch: 'oklch(0.55 0.21 262)', role: 'primary-interaction' },
  azure: { srgb: '#0284c7', oklch: 'oklch(0.59 0.16 238)', role: 'info-scanning' },
  teal: { srgb: '#0d9488', oklch: 'oklch(0.60 0.13 185)', role: 'ai-intelligent-state' },
  emerald: { srgb: '#059669', oklch: 'oklch(0.59 0.15 162)', role: 'status-success' },
  amber: { srgb: '#d97706', oklch: 'oklch(0.68 0.16 70)', role: 'status-warning' },
  coral: { srgb: '#dc2626', oklch: 'oklch(0.58 0.22 27)', role: 'status-danger' },
  violet: { srgb: '#7c3aed', oklch: 'oklch(0.54 0.23 293)', role: 'optional-ai-workspace' },
  cyan: { srgb: '#0891b2', oklch: 'oklch(0.61 0.13 210)', role: 'graph-visualization' },
  rose: { srgb: '#e11d48', oklch: 'oklch(0.59 0.22 14)', role: 'secondary-annotation' }
};

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = toLinear(parseInt(clean.slice(0, 2), 16));
  const g = toLinear(parseInt(clean.slice(2, 4), 16));
  const b = toLinear(parseInt(clean.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function normalizeThemeState(raw: unknown): { state: SerializableThemeState; diagnostic?: string } {
  if (!raw || typeof raw !== 'object') {
    return { state: DEFAULT_THEME_STATE, diagnostic: 'Invalid theme payload; reverted to default.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj['schemaVersion'] !== 1) {
    return { state: DEFAULT_THEME_STATE, diagnostic: `Unknown theme schemaVersion=${String(obj['schemaVersion'])}; reverted to default.` };
  }
  const mode: ThemeModeToken = obj['mode'] === 'light' ? 'light' : 'dark-graphite';
  const accent: AccentFamily = typeof obj['accent'] === 'string' && obj['accent'] in ACCENT_PALETTE_ROLES ? (obj['accent'] as AccentFamily) : 'sapphire';
  const contrast: ContrastModeToken = obj['contrast'] === 'high' ? 'high' : 'standard';
  const transparency: TransparencyModeToken = obj['transparency'] === 'reduced' ? 'reduced' : 'standard';
  const density: DensityToken = obj['density'] === 'compact' || obj['density'] === 'comfortable' ? obj['density'] : 'standard';
  const motion: MotionModeToken = obj['motion'] === 'reduced' ? 'reduced' : 'standard';
  return { state: { schemaVersion: 1, mode, accent, contrast, transparency, density, motion } };
}
