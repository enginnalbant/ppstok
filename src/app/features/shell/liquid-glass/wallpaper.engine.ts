import { Injectable, computed, inject, signal } from '@angular/core';
import { GlassThemeEngine } from './glass-theme.engine';
import {
  Z0_TILEABLE_NOISE_DATA_URI,
  Z0_WALLPAPER_PRESETS,
  resolveZ0WallpaperRuntime,
  type Z0WallpaperPresetId
} from './wallpaper-presets.utils';

@Injectable({ providedIn: 'root' })
export class WallpaperEngine {
  private readonly themeEngine = inject(GlassThemeEngine);
  private readonly presetId = signal<Z0WallpaperPresetId>('sis');
  private readonly ambientDrift = signal<boolean>(false);
  private readonly lowPower = signal<boolean>(false);

  readonly presets = Z0_WALLPAPER_PRESETS;
  readonly noiseTextureUri = Z0_TILEABLE_NOISE_DATA_URI;
  readonly activePresetId = this.presetId.asReadonly();
  readonly ambientDriftRequested = this.ambientDrift.asReadonly();

  readonly runtimeState = computed(() =>
    resolveZ0WallpaperRuntime(this.presetId(), {
      theme: this.themeEngine.activeTheme(),
      ambientDriftRequested: this.ambientDrift(),
      prefersReducedMotion: this.detectReducedMotion(),
      lowPowerMode: this.lowPower(),
      reducedEffects: this.themeEngine.reducedEffects()
    })
  );

  setPreset(id: Z0WallpaperPresetId): void {
    this.presetId.set(id);
  }

  setAmbientDrift(enabled: boolean): void {
    this.ambientDrift.set(Boolean(enabled));
  }

  setLowPowerMode(enabled: boolean): void {
    this.lowPower.set(Boolean(enabled));
  }

  private detectReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
