export type GlassThemeMode = 'light-soft' | 'dark-graphite';
export type GlassDensityMode = 'compact' | 'default' | 'comfortable';
export type GlassMaterialProfile =
  | 'glass-subtle'
  | 'glass-standard'
  | 'glass-elevated'
  | 'glass-floating'
  | 'glass-interactive'
  | 'glass-prominent'
  | 'glass-modal'
  | 'glass-toolbar'
  | 'glass-control';

export interface GlassProfileToken {
  readonly fillAlpha: number;
  readonly blurPx: number;
  readonly refraction: number;
  readonly distortion: number;
  readonly borderAlpha: number;
  readonly topHighlightAlpha: number;
  readonly shadow: string;
  readonly tintRgb: string;
  readonly gradientBorder: boolean;
  readonly scrimAlpha?: number;
}

export const PRIMITIVE_TOKENS = {
  z0SoftWhite: {
    base: '#F7F8FA',
    top: '#FCFCFD',
    bottom: '#F1F3F6',
    warmLight: '#FAF9F6',
    coolLight: '#F5F7FA'
  },
  spacingPx: [4, 8, 12, 16, 20, 24, 32, 48] as const,
  radiusPx: { sm: 6, control: 8, card: 12, window: 14, modal: 20, pill: 9999 },
  typeScalePx: [11, 12, 13, 14, 16, 20, 24, 32] as const,
  fontWeights: [400, 500, 600] as const,
  iconSizesPx: [14, 16, 20, 24] as const,
  motionMs: { micro: 120, standard: 180, panel: 240, window: 360, reducedMax: 80 },
  easing: { standard: 'cubic-bezier(0.2, 0, 0, 1)', exit: 'cubic-bezier(0.4, 0, 1, 1)' },
  focusRing: { widthPx: 2, offsetPx: 2 }
} as const;

export const ACCESSIBILITY_FLOOR_CONTRACT = {
  minBodyTextContrast: 4.5,
  minUiContrast: 3.0,
  businessCriticalMinFillAlpha: 0.85,
  overridableByTheme: ['z0Colors', 'tintRgb', 'accent', 'shadowAlpha'] as const,
  nonOverridableFloors: ['minBodyTextContrast', 'minUiContrast', 'focusRingWidthPx', 'reducedMotionMaxMs'] as const
} as const;

export const GLASS_MATERIAL_PROFILES: Readonly<Record<GlassMaterialProfile, GlassProfileToken>> = {
  'glass-subtle': { fillAlpha: 0.56, blurPx: 8, refraction: 0.004, distortion: 0, borderAlpha: 0.35, topHighlightAlpha: 0.62, shadow: '0 1px 4px rgba(15, 23, 42, 0.04)', tintRgb: '255, 255, 255', gradientBorder: false },
  'glass-standard': { fillAlpha: 0.64, blurPx: 14, refraction: 0.006, distortion: 0, borderAlpha: 0.45, topHighlightAlpha: 0.68, shadow: '0 2px 8px rgba(15, 23, 42, 0.06)', tintRgb: '255, 255, 255', gradientBorder: false },
  'glass-elevated': { fillAlpha: 0.70, blurPx: 18, refraction: 0.008, distortion: 0, borderAlpha: 0.50, topHighlightAlpha: 0.72, shadow: '0 4px 16px rgba(15, 23, 42, 0.08)', tintRgb: '255, 255, 255', gradientBorder: false },
  'glass-floating': { fillAlpha: 0.72, blurPx: 24, refraction: 0.010, distortion: 0, borderAlpha: 0.55, topHighlightAlpha: 0.76, shadow: '0 12px 32px rgba(15, 23, 42, 0.10)', tintRgb: '255, 255, 255', gradientBorder: true },
  'glass-interactive': { fillAlpha: 0.62, blurPx: 12, refraction: 0.006, distortion: 0, borderAlpha: 0.45, topHighlightAlpha: 0.70, shadow: '0 2px 8px rgba(15, 23, 42, 0.05)', tintRgb: '255, 255, 255', gradientBorder: false },
  'glass-prominent': { fillAlpha: 0.76, blurPx: 20, refraction: 0.012, distortion: 0, borderAlpha: 0.60, topHighlightAlpha: 0.78, shadow: '0 8px 24px rgba(15, 23, 42, 0.10)', tintRgb: '255, 255, 255', gradientBorder: true },
  'glass-modal': { fillAlpha: 0.82, blurPx: 28, refraction: 0.010, distortion: 0, borderAlpha: 0.60, topHighlightAlpha: 0.80, shadow: '0 24px 48px rgba(15, 23, 42, 0.14)', tintRgb: '255, 255, 255', gradientBorder: true, scrimAlpha: 0.18 },
  'glass-toolbar': { fillAlpha: 0.68, blurPx: 16, refraction: 0.008, distortion: 0, borderAlpha: 0.50, topHighlightAlpha: 0.74, shadow: '0 1px 6px rgba(15, 23, 42, 0.05)', tintRgb: '255, 255, 255', gradientBorder: false },
  'glass-control': { fillAlpha: 0.60, blurPx: 10, refraction: 0.005, distortion: 0, borderAlpha: 0.50, topHighlightAlpha: 0.72, shadow: '0 1px 3px rgba(15, 23, 42, 0.05)', tintRgb: '255, 255, 255', gradientBorder: false }
};

export const DENSITY_SCALE: Readonly<Record<GlassDensityMode, { padPx: number; gapPx: number; rowHeightPx: number }>> = {
  compact: { padPx: 8, gapPx: 6, rowHeightPx: 32 },
  default: { padPx: 12, gapPx: 10, rowHeightPx: 40 },
  comfortable: { padPx: 16, gapPx: 14, rowHeightPx: 48 }
};

export const VALID_GLASS_PROFILES = Object.keys(GLASS_MATERIAL_PROFILES) as readonly GlassMaterialProfile[];

export function buildRootCssVariables(
  theme: GlassThemeMode,
  density: GlassDensityMode,
  effectIntensity: number,
  reducedEffects: boolean,
  overrides: Partial<Record<GlassMaterialProfile, Partial<GlassProfileToken>>> = {}
): Record<string, string> {
  const factor = reducedEffects ? 0 : Math.min(Math.max(effectIntensity, 0), 100) / 100;
  const d = DENSITY_SCALE[density];
  const isDark = theme === 'dark-graphite';
  const vars: Record<string, string> = {
    '--lg-density-pad': `${d.padPx}px`,
    '--lg-density-gap': `${d.gapPx}px`,
    '--lg-density-row': `${d.rowHeightPx}px`,
    '--lg-effect-intensity': String(Math.round(factor * 100)),
    '--lg-text-primary': isDark ? '#F1F5F9' : '#0F172A',
    '--lg-text-secondary': isDark ? '#CBD5E1' : '#334155',
    '--lg-text-muted': isDark ? '#94A3B8' : '#475569',
    '--lg-critical-surface': isDark ? 'rgba(23, 30, 43, 0.94)' : 'rgba(255, 255, 255, 0.92)',
    '--lg-focus-ring-color': isDark ? '#60A5FA' : '#2563EB'
  };

  for (const profile of VALID_GLASS_PROFILES) {
    const base = GLASS_MATERIAL_PROFILES[profile];
    const patch = overrides[profile] ?? {};
    const fillAlpha = reducedEffects ? Math.max(0.92, patch.fillAlpha ?? base.fillAlpha) : (patch.fillAlpha ?? base.fillAlpha);
    const blurPx = Math.round((patch.blurPx ?? base.blurPx) * factor);
    const borderAlpha = patch.borderAlpha ?? base.borderAlpha;
    const topHighlightAlpha = reducedEffects ? 0 : (patch.topHighlightAlpha ?? base.topHighlightAlpha) * factor;
    const rgb = isDark ? '24, 32, 46' : (patch.tintRgb ?? base.tintRgb);
    const borderRgb = isDark ? '255, 255, 255' : '255, 255, 255';
    vars[`--lg-${profile}-fill`] = `rgba(${rgb}, ${fillAlpha.toFixed(2)})`;
    vars[`--lg-${profile}-blur`] = `${blurPx}px`;
    vars[`--lg-${profile}-border`] = `rgba(${borderRgb}, ${(isDark ? borderAlpha * 0.35 : borderAlpha).toFixed(2)})`;
    vars[`--lg-${profile}-highlight`] = `rgba(255, 255, 255, ${topHighlightAlpha.toFixed(2)})`;
    vars[`--lg-${profile}-shadow`] = patch.shadow ?? base.shadow;
  }
  return vars;
}
