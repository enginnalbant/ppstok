import { Injectable, inject, signal } from '@angular/core';
import { GlassThemeEngine } from './glass-theme.engine';
import { GLASS_MATERIAL_PROFILES, type GlassMaterialProfile } from './liquid-glass-tokens.utils';

export type ActiveGlassBackend = 'webgpu' | 'webgl2' | 'css-liquid' | 'reduced-opaque';

interface LiquidGlInstance {
  destroy?: () => void;
  setTint?: (tint: string | null) => void;
}

@Injectable({ providedIn: 'root' })
export class LiquidGlassRuntimeEngine {
  private readonly theme = inject(GlassThemeEngine);
  private readonly activeInstances = new Map<string, LiquidGlInstance>();
  private readonly maxConcurrentGpuLenses = 3;

  readonly gpuEnabled = signal<boolean>(true);
  readonly activeBackend = signal<ActiveGlassBackend>('css-liquid');
  readonly activeLensCount = signal<number>(0);
  readonly contextLost = signal<boolean>(false);

  async attachSurface(
    surfaceId: string,
    selector: string,
    profile: GlassMaterialProfile,
    options: { businessCritical?: boolean; zIndex?: number } = {}
  ): Promise<void> {
    if (typeof window === 'undefined' || options.businessCritical) return;
    if (!this.gpuEnabled() || this.theme.reducedEffects() || this.contextLost() || this.detectReducedMotion()) {
      this.activeBackend.set(this.theme.reducedEffects() ? 'reduced-opaque' : 'css-liquid');
      return;
    }
    if (this.activeInstances.has(surfaceId) || this.activeInstances.size >= this.maxConcurrentGpuLenses) {
      return;
    }

    const token = GLASS_MATERIAL_PROFILES[profile];
    try {
      const mod = await import('liquid-gl');
      const liquidGLFn = (mod.default ?? mod) as (opts: Record<string, unknown>) => LiquidGlInstance;
      if (typeof liquidGLFn !== 'function') return;

      const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
      const instance = liquidGLFn({
        engine: 'auto',
        snapshot: '#pp-z0-env',
        target: selector,
        content: false,
        resolution: 1.25,
        zIndex: options.zIndex,
        refraction: token.refraction,
        aberration: 0,
        bevelDepth: 0.08,
        bevelWidth: 0.14,
        frost: Math.min(token.blurPx, 18),
        shadow: false,
        specular: !this.detectReducedMotion(),
        reveal: 'none',
        tilt: false,
        draggable: false,
        interaction: 'none',
        magnify: 1,
        tint: null,
        helper: false
      });

      this.activeInstances.set(surfaceId, instance);
      this.activeLensCount.set(this.activeInstances.size);
      this.activeBackend.set(hasWebGpu ? 'webgpu' : 'webgl2');
      this.bindContextLossGuard();
    } catch {
      this.activeBackend.set('css-liquid');
    }
  }

  detachSurface(surfaceId: string): void {
    const inst = this.activeInstances.get(surfaceId);
    if (inst?.destroy) {
      try { inst.destroy(); } catch { /* safe teardown */ }
    }
    this.activeInstances.delete(surfaceId);
    this.activeLensCount.set(this.activeInstances.size);
    if (this.activeInstances.size === 0) {
      this.activeBackend.set(this.theme.reducedEffects() ? 'reduced-opaque' : 'css-liquid');
    }
  }

  setGpuEnabled(enabled: boolean): void {
    this.gpuEnabled.set(enabled);
    if (!enabled) this.disposeAll();
  }

  disposeAll(): void {
    for (const id of [...this.activeInstances.keys()]) {
      this.detachSurface(id);
    }
  }

  private bindContextLossGuard(): void {
    if (typeof document === 'undefined') return;
    const canvases = document.querySelectorAll('canvas');
    canvases.forEach(canvas => {
      if (canvas.dataset['ppContextGuard']) return;
      canvas.dataset['ppContextGuard'] = '1';
      canvas.addEventListener('webglcontextlost', () => {
        this.contextLost.set(true);
        this.disposeAll();
        this.activeBackend.set('css-liquid');
      });
    });
  }

  private detectReducedMotion(): boolean {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  }
}
