import type { GlassThemeMode } from './liquid-glass-tokens.utils';

export type Z0WallpaperPresetId = 'sis' | 'gun-isigi' | 'porselen' | 'kagit';

export interface Z0WallpaperPreset {
  readonly id: Z0WallpaperPresetId;
  readonly label: string;
  readonly baseFillHex: string;
  readonly gradientCss: string;
  readonly ambientLightsCss: string;
  readonly noiseOpacity: number;
  readonly defaultMotionEnabled: false;
  readonly luminance: number;
}

export interface Z0WallpaperRuntimeState {
  readonly preset: Z0WallpaperPreset;
  readonly effectiveBackgroundCss: string;
  readonly noiseOpacity: number;
  readonly driftActive: boolean;
  readonly staticFallbackReason?: string;
}

/**
 * Tileable inline SVG grain texture (< 0.4 KB, no mix-blend-mode, <= 64 KB budget).
 */
export const Z0_TILEABLE_NOISE_DATA_URI =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='96' height='96' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E")`;

export const Z0_WALLPAPER_PRESETS: readonly Z0WallpaperPreset[] = [
  {
    id: 'sis',
    label: 'Sis (Varsayılan)',
    baseFillHex: '#F7F8FA',
    gradientCss: 'linear-gradient(180deg, #FCFCFD 0%, #F1F3F6 100%)',
    ambientLightsCss:
      'radial-gradient(62% 52% at 14% 10%, rgba(250, 249, 246, 0.08), transparent 72%), ' +
      'radial-gradient(58% 48% at 86% 88%, rgba(219, 234, 254, 0.07), transparent 72%)',
    noiseOpacity: 0.025,
    defaultMotionEnabled: false,
    luminance: 0.94
  },
  {
    id: 'gun-isigi',
    label: 'Gün Işığı',
    baseFillHex: '#FAF9F6',
    gradientCss: 'linear-gradient(180deg, #FCFCFD 0%, #F5F4F0 100%)',
    ambientLightsCss:
      'radial-gradient(60% 50% at 18% 12%, rgba(254, 243, 199, 0.06), transparent 70%), ' +
      'radial-gradient(55% 45% at 82% 84%, rgba(245, 247, 250, 0.08), transparent 70%)',
    noiseOpacity: 0.022,
    defaultMotionEnabled: false,
    luminance: 0.96
  },
  {
    id: 'porselen',
    label: 'Porselen',
    baseFillHex: '#F5F7FA',
    gradientCss: 'linear-gradient(180deg, #FCFCFD 0%, #EEF1F6 100%)',
    ambientLightsCss:
      'radial-gradient(58% 48% at 12% 14%, rgba(226, 232, 240, 0.07), transparent 70%), ' +
      'radial-gradient(60% 50% at 88% 82%, rgba(207, 250, 254, 0.06), transparent 70%)',
    noiseOpacity: 0.028,
    defaultMotionEnabled: false,
    luminance: 0.93
  },
  {
    id: 'kagit',
    label: 'Kağıt',
    baseFillHex: '#F7F8FA',
    gradientCss: 'linear-gradient(180deg, #FAF9F6 0%, #F1F3F6 100%)',
    ambientLightsCss:
      'radial-gradient(64% 52% at 20% 8%, rgba(250, 249, 246, 0.08), transparent 74%), ' +
      'radial-gradient(52% 46% at 80% 90%, rgba(241, 243, 246, 0.06), transparent 72%)',
    noiseOpacity: 0.032,
    defaultMotionEnabled: false,
    luminance: 0.95
  }
];

export function resolveZ0WallpaperPreset(id: string): Z0WallpaperPreset {
  return Z0_WALLPAPER_PRESETS.find(p => p.id === id) ?? Z0_WALLPAPER_PRESETS[0];
}

export function resolveZ0WallpaperRuntime(
  presetId: string,
  options: {
    theme: GlassThemeMode;
    ambientDriftRequested: boolean;
    prefersReducedMotion: boolean;
    lowPowerMode: boolean;
    reducedEffects: boolean;
  }
): Z0WallpaperRuntimeState {
  const preset = resolveZ0WallpaperPreset(presetId);
  const darkBase = 'linear-gradient(180deg, #121826 0%, #0F141E 100%)';
  const effectiveBackgroundCss =
    options.theme === 'dark-graphite'
      ? darkBase
      : `${preset.ambientLightsCss}, ${preset.gradientCss}`;

  const noiseOpacity = options.reducedEffects ? 0 : preset.noiseOpacity;
  if (options.prefersReducedMotion || options.lowPowerMode || options.reducedEffects) {
    return {
      preset,
      effectiveBackgroundCss,
      noiseOpacity,
      driftActive: false,
      staticFallbackReason: 'Azaltılmış hareket / düşük güç nedeniyle statik Z0 etkin.'
    };
  }
  return {
    preset,
    effectiveBackgroundCss,
    noiseOpacity,
    driftActive: options.ambientDriftRequested
  };
}
