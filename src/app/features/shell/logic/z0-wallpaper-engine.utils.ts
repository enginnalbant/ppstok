export type WallpaperKind = 'css-gradient' | 'static-image' | 'muted-video' | 'canvas-shader' | '3d-scene';
export type WallpaperRenderMode = 'webgpu' | 'webgl2' | 'css-gradient' | 'static-fallback' | 'solid-neutral';
export type ChromeTone = 'dark-chrome' | 'light-chrome';

export interface WallpaperDefinition {
  readonly id: string;
  readonly label: string;
  readonly kind: WallpaperKind;
  readonly cssBackground: string;
  readonly luminance: number;
  readonly motionProfile: 'none' | 'ambient' | 'active';
  readonly minCapability: 'css' | 'webgl2' | 'webgpu';
  readonly license: string;
}

export interface WallpaperRuntimeCapabilities {
  readonly webgpu: boolean;
  readonly webgl2: boolean;
  readonly prefersReducedMotion: boolean;
  readonly prefersReducedTransparency: boolean;
  readonly highContrast: boolean;
  readonly tabHidden: boolean;
  readonly powerSave: boolean;
}

export interface WallpaperEngineResolution {
  readonly wallpaper: WallpaperDefinition;
  readonly renderMode: WallpaperRenderMode;
  readonly paused: boolean;
  readonly adaptiveChromeTone: ChromeTone;
  readonly allowCrossFade: boolean;
  readonly fallbackReason?: string;
}

export const WALLPAPER_CATALOG: readonly WallpaperDefinition[] = [
  {
    id: 'graphite-aurora',
    label: 'Grafit Aurora (Varsayılan)',
    kind: 'css-gradient',
    cssBackground: 'radial-gradient(60% 48% at 16% 12%, rgba(37, 99, 235, 0.24), transparent 70%), radial-gradient(52% 45% at 84% 82%, rgba(20, 184, 166, 0.20), transparent 70%), #0f141e',
    luminance: 0.14,
    motionProfile: 'none',
    minCapability: 'css',
    license: 'PPSTOK First-Party CSS'
  },
  {
    id: 'deep-slate-neutral',
    label: 'Sade Koyu Grafit',
    kind: 'css-gradient',
    cssBackground: '#0f141e',
    luminance: 0.12,
    motionProfile: 'none',
    minCapability: 'css',
    license: 'PPSTOK First-Party CSS'
  },
  {
    id: 'porcelain-mist',
    label: 'Porselen Sis (Açık)',
    kind: 'css-gradient',
    cssBackground: 'radial-gradient(55% 45% at 15% 10%, rgba(59, 130, 246, 0.12), transparent 70%), radial-gradient(50% 45% at 85% 85%, rgba(20, 184, 166, 0.10), transparent 70%), #eef2f7',
    luminance: 0.88,
    motionProfile: 'none',
    minCapability: 'css',
    license: 'PPSTOK First-Party CSS'
  },
  {
    id: 'industrial-mesh-3d',
    label: 'Endüstriyel Kafes (Opsiyonel GPU)',
    kind: '3d-scene',
    cssBackground: 'radial-gradient(50% 50% at 50% 40%, rgba(6, 182, 212, 0.22), transparent 72%), #0b1120',
    luminance: 0.15,
    motionProfile: 'ambient',
    minCapability: 'webgl2',
    license: 'PPSTOK First-Party Procedural'
  }
];

export function resolveWallpaperById(id: string): WallpaperDefinition {
  return WALLPAPER_CATALOG.find(w => w.id === id) ?? WALLPAPER_CATALOG[0];
}

export function resolveWallpaperEngineState(
  wallpaperId: string,
  caps: WallpaperRuntimeCapabilities
): WallpaperEngineResolution {
  const wallpaper = resolveWallpaperById(wallpaperId);
  const adaptiveChromeTone: ChromeTone = wallpaper.luminance >= 0.55 ? 'light-chrome' : 'dark-chrome';
  const paused = caps.tabHidden || caps.prefersReducedMotion || caps.powerSave;
  const allowCrossFade = !caps.prefersReducedMotion && !caps.tabHidden;

  if (caps.highContrast || caps.prefersReducedTransparency) {
    return {
      wallpaper,
      renderMode: 'solid-neutral',
      paused: true,
      adaptiveChromeTone,
      allowCrossFade: false,
      fallbackReason: 'Yüksek kontrast veya azaltılmış saydamlık nedeniyle sade nötr arka plan etkin.'
    };
  }

  if (wallpaper.kind === '3d-scene' || wallpaper.kind === 'canvas-shader') {
    if (!paused && caps.webgpu) return { wallpaper, renderMode: 'webgpu', paused: false, adaptiveChromeTone, allowCrossFade };
    if (!paused && caps.webgl2) return { wallpaper, renderMode: 'webgl2', paused: false, adaptiveChromeTone, allowCrossFade };
    return {
      wallpaper,
      renderMode: 'static-fallback',
      paused: true,
      adaptiveChromeTone,
      allowCrossFade,
      fallbackReason: paused ? 'Hareket azaltma/arka plan sekmesi nedeniyle statik önizleme.' : 'WebGPU/WebGL2 yok; statik CSS geri dönüşü.'
    };
  }

  return { wallpaper, renderMode: 'css-gradient', paused, adaptiveChromeTone, allowCrossFade };
}

const ALLOWED_MEDIA_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm']);
const MAX_WALLPAPER_BYTES = 8 * 1024 * 1024;

export function validateUserWallpaperMedia(mime: string, sizeBytes: number): { valid: boolean; reason?: string } {
  if (!ALLOWED_MEDIA_MIME.has(mime.toLowerCase())) {
    return { valid: false, reason: `Desteklenmeyen medya türü: ${mime}` };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_WALLPAPER_BYTES) {
    return { valid: false, reason: 'Medya boyutu 8 MB sınırını aşamaz.' };
  }
  return { valid: true };
}
