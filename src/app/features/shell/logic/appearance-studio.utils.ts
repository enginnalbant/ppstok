import {
  ACCENT_PALETTE_ROLES,
  type AccentFamily,
  type DensityToken,
  type MotionModeToken,
  type ThemeModeToken,
  type TransparencyModeToken
} from '../design-system/design-tokens.utils';
import { WALLPAPER_CATALOG } from './z0-wallpaper-engine.utils';

export type DockVisibilityMode = 'pinned' | 'auto-hide' | 'focus-hidden';
export type HeaderVisibilityMode = 'floating' | 'compact' | 'focus-hidden';

export interface AppearancePreferences {
  readonly schemaVersion: 1;
  readonly themeMode: ThemeModeToken;
  readonly accentId: AccentFamily;
  readonly density: DensityToken;
  readonly transparencyMode: TransparencyModeToken;
  readonly motionMode: MotionModeToken;
  readonly wallpaperId: string;
  readonly dockMode: DockVisibilityMode;
  readonly headerMode: HeaderVisibilityMode;
}

export interface OsAccessibilityOverrides {
  readonly prefersReducedMotion: boolean;
  readonly prefersReducedTransparency: boolean;
  readonly highContrast: boolean;
}

export interface AppearanceStudioSession {
  readonly committed: AppearancePreferences;
  readonly draft: AppearancePreferences;
  readonly dirty: boolean;
  readonly history: readonly AppearancePreferences[];
}

export const DEFAULT_APPEARANCE_PREFERENCES: AppearancePreferences = {
  schemaVersion: 1,
  themeMode: 'dark-graphite',
  accentId: 'sapphire',
  density: 'standard',
  transparencyMode: 'standard',
  motionMode: 'standard',
  wallpaperId: 'graphite-aurora',
  dockMode: 'pinned',
  headerMode: 'floating'
};

export function createAppearanceSession(initial: AppearancePreferences = DEFAULT_APPEARANCE_PREFERENCES): AppearanceStudioSession {
  return { committed: initial, draft: initial, dirty: false, history: [] };
}

export function updateAppearanceDraft(
  session: AppearanceStudioSession,
  patch: Partial<AppearancePreferences>
): AppearanceStudioSession {
  return { ...session, draft: { ...session.draft, ...patch }, dirty: true };
}

export function applyAppearanceDraft(session: AppearanceStudioSession): AppearanceStudioSession {
  return {
    committed: session.draft,
    draft: session.draft,
    dirty: false,
    history: [...session.history.slice(-19), session.committed]
  };
}

export function cancelAppearanceDraft(session: AppearanceStudioSession): AppearanceStudioSession {
  return { ...session, draft: session.committed, dirty: false };
}

export function resetAppearanceToDefault(session: AppearanceStudioSession): AppearanceStudioSession {
  return {
    committed: DEFAULT_APPEARANCE_PREFERENCES,
    draft: DEFAULT_APPEARANCE_PREFERENCES,
    dirty: false,
    history: [...session.history.slice(-19), session.committed]
  };
}

/**
 * Accessibility overrides ALWAYS win over decorative preferences (07-appearance-studio §2/§7).
 */
export function resolveEffectiveAppearance(
  prefs: AppearancePreferences,
  os: OsAccessibilityOverrides
): AppearancePreferences {
  return {
    ...prefs,
    motionMode: os.prefersReducedMotion ? 'reduced' : prefs.motionMode,
    transparencyMode: os.prefersReducedTransparency || os.highContrast ? 'reduced' : prefs.transparencyMode
  };
}

export function validateImportedAppearance(raw: unknown): {
  valid: boolean;
  preferences?: AppearancePreferences;
  fieldErrors: readonly string[];
} {
  const fieldErrors: string[] = [];
  if (!raw || typeof raw !== 'object') return { valid: false, fieldErrors: ['Geçersiz JSON nesnesi.'] };
  const obj = raw as Record<string, unknown>;
  if ('customCss' in obj || 'style' in obj) {
    fieldErrors.push('Serbest CSS enjeksiyonu (customCss/style) güvenlik gereği yasaktır.');
  }
  if (obj['schemaVersion'] !== 1) fieldErrors.push('schemaVersion 1 olmalıdır.');
  if (obj['themeMode'] !== 'dark-graphite' && obj['themeMode'] !== 'light') fieldErrors.push('Geçersiz themeMode.');
  if (typeof obj['accentId'] !== 'string' || !(obj['accentId'] in ACCENT_PALETTE_ROLES)) fieldErrors.push('Geçersiz accentId.');
  if (!['compact', 'standard', 'comfortable'].includes(String(obj['density']))) fieldErrors.push('Geçersiz density.');
  if (typeof obj['wallpaperId'] !== 'string' || !WALLPAPER_CATALOG.some(w => w.id === obj['wallpaperId'])) {
    fieldErrors.push('Bilinmeyen wallpaperId.');
  }
  if (fieldErrors.length > 0) return { valid: false, fieldErrors };
  return {
    valid: true,
    fieldErrors: [],
    preferences: {
      schemaVersion: 1,
      themeMode: obj['themeMode'] as ThemeModeToken,
      accentId: obj['accentId'] as AccentFamily,
      density: obj['density'] as DensityToken,
      transparencyMode: obj['transparencyMode'] === 'reduced' ? 'reduced' : 'standard',
      motionMode: obj['motionMode'] === 'reduced' ? 'reduced' : 'standard',
      wallpaperId: obj['wallpaperId'] as string,
      dockMode: obj['dockMode'] === 'auto-hide' || obj['dockMode'] === 'focus-hidden' ? obj['dockMode'] : 'pinned',
      headerMode: obj['headerMode'] === 'compact' || obj['headerMode'] === 'focus-hidden' ? obj['headerMode'] : 'floating'
    }
  };
}
