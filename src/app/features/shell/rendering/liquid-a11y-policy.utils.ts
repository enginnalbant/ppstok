export type ResolvedGlassMaterialMode = 'liquid-refract' | 'frosted-css' | 'opaque-solid' | 'high-contrast-solid';

export interface OsAccessibilityPreferences {
  readonly prefersReducedTransparency: boolean;
  readonly prefersReducedMotion: boolean;
  readonly prefersHighContrast: boolean;
  readonly forcedColors: boolean;
}

export interface UserVisualPreferences {
  readonly enableLiquidEffects: boolean;
  readonly transparencyMode: 'standard' | 'reduced';
  readonly highContrast: boolean;
  readonly wallpaperLuminance: number;
}

export interface GlassAccessibilityResolution {
  readonly materialMode: ResolvedGlassMaterialMode;
  readonly allowRefraction: boolean;
  readonly allowAmbientMotion: boolean;
  readonly borderWeightPx: 1 | 2;
  readonly focusRingWidthPx: 2 | 3;
  readonly osOverrideActive: boolean;
  readonly contrastSafetyNote: string;
}

/**
 * Resolves component-level glass accessibility by combining OS and user preferences.
 * OS accessibility requirements always outrank decorative user customization.
 */
export function resolveGlassAccessibilityPolicy(
  os: OsAccessibilityPreferences,
  user: UserVisualPreferences
): GlassAccessibilityResolution {
  const highContrast = os.prefersHighContrast || os.forcedColors || user.highContrast;
  const reducedTransparency = os.prefersReducedTransparency || user.transparencyMode === 'reduced';
  const reducedMotion = os.prefersReducedMotion;
  const osOverrideActive =
    os.prefersReducedTransparency || os.prefersReducedMotion || os.prefersHighContrast || os.forcedColors;

  if (highContrast) {
    return {
      materialMode: 'high-contrast-solid',
      allowRefraction: false,
      allowAmbientMotion: false,
      borderWeightPx: 2,
      focusRingWidthPx: 3,
      osOverrideActive,
      contrastSafetyNote: 'Yüksek kontrast / zorunlu renkler etkin: opak yüzeyler ve 2px kenarlık uygulanır.'
    };
  }

  if (reducedTransparency) {
    return {
      materialMode: 'opaque-solid',
      allowRefraction: false,
      allowAmbientMotion: !reducedMotion,
      borderWeightPx: 1,
      focusRingWidthPx: 2,
      osOverrideActive,
      contrastSafetyNote: 'Azaltılmış saydamlık etkin: tüm cam bileşenler opak geri dönüş kullanır.'
    };
  }

  if (reducedMotion || !user.enableLiquidEffects) {
    return {
      materialMode: 'frosted-css',
      allowRefraction: false,
      allowAmbientMotion: false,
      borderWeightPx: 1,
      focusRingWidthPx: 2,
      osOverrideActive,
      contrastSafetyNote: 'Sıvı kırılma kapalı; sabit buzlu CSS camı uygulanır.'
    };
  }

  const extremeWallpaper = user.wallpaperLuminance > 0.85 || user.wallpaperLuminance < 0.06;
  return {
    materialMode: extremeWallpaper ? 'frosted-css' : 'liquid-refract',
    allowRefraction: !extremeWallpaper,
    allowAmbientMotion: true,
    borderWeightPx: 1,
    focusRingWidthPx: 2,
    osOverrideActive: false,
    contrastSafetyNote: extremeWallpaper
      ? 'Yüksek/düşük duvar kâğıdı parlaklığı nedeniyle buzlu cam kontrast koruması etkin.'
      : 'Bileşen düzeyinde sıvı cam etkin; metin DOM katmanı kırılma örneklemesinin üzerindedir.'
  };
}
