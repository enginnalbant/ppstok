import {
  ACCESSIBILITY_FLOOR_CONTRACT,
  GLASS_MATERIAL_PROFILES,
  VALID_GLASS_PROFILES,
  buildRootCssVariables,
  type GlassDensityMode,
  type GlassMaterialProfile,
  type GlassProfileToken,
  type GlassThemeMode
} from './liquid-glass-tokens.utils';

export interface GlassThemeState {
  readonly schemaVersion: 1;
  readonly theme: GlassThemeMode;
  readonly density: GlassDensityMode;
  readonly effectIntensity: number;
  readonly reducedEffects: boolean;
  readonly overrides: Readonly<Partial<Record<GlassMaterialProfile, Partial<GlassProfileToken>>>>;
}

export const GLASS_THEME_STORAGE_KEY = 'ppstok.glass-theme.v1';

const VALID_THEMES = new Set<GlassThemeMode>(['light-soft', 'dark-graphite']);
const VALID_DENSITIES = new Set<GlassDensityMode>(['compact', 'default', 'comfortable']);
const VALID_PROFILE_SET = new Set<string>(VALID_GLASS_PROFILES);

export function createDefaultGlassThemeState(): GlassThemeState {
  return {
    schemaVersion: 1,
    theme: 'light-soft',
    density: 'default',
    effectIntensity: 100,
    reducedEffects: false,
    overrides: {}
  };
}

export function validateThemeMode(value: unknown): value is GlassThemeMode {
  return typeof value === 'string' && VALID_THEMES.has(value as GlassThemeMode);
}

export function validateDensityMode(value: unknown): value is GlassDensityMode {
  return typeof value === 'string' && VALID_DENSITIES.has(value as GlassDensityMode);
}

export function validateEffectIntensity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`Geçersiz efekt yoğunluğu (0-100 arası olmalıdır): ${String(value)}`);
  }
  return Math.round(value);
}

export function validateProfileOverride(
  profile: GlassMaterialProfile,
  patch: Partial<GlassProfileToken>
): Partial<GlassProfileToken> {
  if (!VALID_PROFILE_SET.has(profile)) {
    throw new Error(`Geçersiz malzeme profili: ${String(profile)}`);
  }
  if (patch.fillAlpha !== undefined) {
    if (!Number.isFinite(patch.fillAlpha) || patch.fillAlpha < 0.45 || patch.fillAlpha > 1) {
      throw new Error(`fillAlpha WCAG kontrast alt sınırının altında veya aralık dışı: ${patch.fillAlpha}`);
    }
  }
  if (patch.blurPx !== undefined) {
    if (!Number.isFinite(patch.blurPx) || patch.blurPx < 0 || patch.blurPx > 40) {
      throw new Error(`blurPx 0-40px aralığında olmalıdır: ${patch.blurPx}`);
    }
  }
  return { ...patch };
}

export function resolveProfileToken(
  state: GlassThemeState,
  profile: GlassMaterialProfile
): GlassProfileToken {
  const base = GLASS_MATERIAL_PROFILES[profile];
  const patch = state.overrides[profile] ?? {};
  const factor = state.reducedEffects ? 0 : state.effectIntensity / 100;
  return {
    ...base,
    ...patch,
    fillAlpha: state.reducedEffects
      ? Math.max(ACCESSIBILITY_FLOOR_CONTRACT.businessCriticalMinFillAlpha, patch.fillAlpha ?? base.fillAlpha)
      : (patch.fillAlpha ?? base.fillAlpha),
    blurPx: Math.round((patch.blurPx ?? base.blurPx) * factor)
  };
}

export function computeThemeRootVariables(state: GlassThemeState): Record<string, string> {
  return buildRootCssVariables(
    state.theme,
    state.density,
    state.effectIntensity,
    state.reducedEffects,
    state.overrides
  );
}

export function parseStoredGlassTheme(raw: string | null): GlassThemeState {
  const fallback = createDefaultGlassThemeState();
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<GlassThemeState>;
    const theme = validateThemeMode(parsed.theme) ? parsed.theme : fallback.theme;
    const density = validateDensityMode(parsed.density) ? parsed.density : fallback.density;
    const effectIntensity =
      typeof parsed.effectIntensity === 'number' && parsed.effectIntensity >= 0 && parsed.effectIntensity <= 100
        ? Math.round(parsed.effectIntensity)
        : fallback.effectIntensity;
    const reducedEffects = typeof parsed.reducedEffects === 'boolean' ? parsed.reducedEffects : false;
    return { schemaVersion: 1, theme, density, effectIntensity, reducedEffects, overrides: {} };
  } catch {
    return fallback;
  }
}
