import { DestroyRef, Injectable, NgZone, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { GlassThemeEngine } from './glass-theme.engine';
import type { GlassMaterialProfile } from './liquid-glass-tokens.utils';
import { LiquidGlassCore, type LensFactory, type LensHandle } from './engine/liquid-glass-core';
import {
  FrameSampler, detectCapabilities, selectTier,
  type EffectsMode, type GlassCapabilities, type QualityTier
} from './engine/glass-quality.utils';

export type ActiveGlassBackend = 'webgpu' | 'webgl2' | 'css-liquid' | 'reduced-opaque';

type LiquidGlFn = (opts: Record<string, unknown>) => unknown;

/** Angular facade over {@link LiquidGlassCore}. Components never call liquid-gl directly. */
@Injectable({ providedIn: 'root' })
export class LiquidGlassRuntimeEngine {
  private readonly theme = inject(GlassThemeEngine);
  private readonly zone = inject(NgZone);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly caps: GlassCapabilities = detectCapabilities();
  private readonly sampler: FrameSampler;
  private readonly core: LiquidGlassCore;
  private readonly guarded = new WeakSet<HTMLCanvasElement>();
  private readonly observers = new Map<string, IntersectionObserver>();
  private rafId = 0;
  private last = 0;

  readonly effectsMode = signal<EffectsMode>('auto');
  readonly tier = signal<QualityTier>(0);
  readonly gpuEnabled = signal<boolean>(true);
  readonly activeBackend = signal<ActiveGlassBackend>('css-liquid');
  readonly activeLensCount = signal<number>(0);
  readonly contextLost = signal<boolean>(false);

  constructor() {
    this.core = new LiquidGlassCore(this.lensFactory, undefined, () => this.sync());
    this.sampler = new FrameSampler(selectTier(this.caps, 'auto'));
    this.applyMode('auto');
    if (this.browser) {
      document.addEventListener('visibilitychange', this.onVisibility);
      inject(DestroyRef).onDestroy(() => this.destroyEngine());
    }
  }

  /** Back-compat entry used by the shell: registers a lens-eligible surface. */
  async attachSurface(
    surfaceId: string, selector: string, profile: GlassMaterialProfile,
    options: { businessCritical?: boolean; zIndex?: number; priority?: number } = {}
  ): Promise<void> {
    if (!this.browser) return;
    this.core.registerSurface(surfaceId, selector, profile, options);
    this.observeVisibility(surfaceId, selector);
  }

  detachSurface(surfaceId: string): void {
    this.observers.get(surfaceId)?.disconnect();
    this.observers.delete(surfaceId);
    this.core.unregisterSurface(surfaceId);
  }

  setEffectsMode(mode: EffectsMode): void { this.effectsMode.set(mode); this.applyMode(mode); }
  setGlobalIntensity(v: number): void { this.core.setGlobalIntensity(v); }
  setGpuEnabled(enabled: boolean): void { this.gpuEnabled.set(enabled); this.setEffectsMode(enabled ? 'auto' : 'off'); }
  pause(): void { this.core.pause(); }
  resume(): void { this.core.resume(); }
  disposeAll(): void { this.observers.forEach(o => o.disconnect()); this.observers.clear(); this.core.clear(); }
  counters() { return this.core.counters(); }

  private applyMode(mode: EffectsMode): void {
    const reduced = this.theme.reducedEffects();
    const ceiling = reduced ? 0 : selectTier(this.caps, mode);
    this.sampler.setCeiling(ceiling, performance.now());
    this.core.setReducedMotion(this.caps.reducedMotion);
    this.setTier(this.contextLost() ? Math.min(ceiling, 1) as QualityTier : ceiling);
  }

  private setTier(t: QualityTier): void {
    this.tier.set(t);
    this.core.setQualityTier(t);
    this.sync();
  }

  private sync(): void {
    const n = this.core.activeIds().length;
    this.activeLensCount.set(n);
    const t = this.tier();
    this.activeBackend.set(n > 0 ? ('gpu' in (typeof navigator === 'undefined' ? {} : navigator) ? 'webgpu' : 'webgl2')
      : t === 0 ? 'reduced-opaque' : 'css-liquid');
    if (n > 0) this.startLoop(); else this.stopLoop();
  }

  /** Frame-time sampler runs only while ≥1 lens is alive, outside the Angular zone. */
  private startLoop(): void {
    if (this.rafId || !this.browser) return;
    this.last = performance.now();
    this.zone.runOutsideAngular(() => {
      const tick = (now: number) => {
        const next = this.sampler.push(now - this.last, now);
        this.last = now;
        if (next !== null) this.zone.run(() => this.setTier(next));
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    });
  }

  private stopLoop(): void { if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = 0; } }

  private readonly onVisibility = (): void => { if (document.hidden) this.core.pause(); else this.core.resume(); };

  private observeVisibility(id: string, selector: string): void {
    const el = document.querySelector(selector);
    if (!el || typeof IntersectionObserver === 'undefined' || this.observers.has(id)) return;
    const io = new IntersectionObserver(entries => {
      const vis = entries[entries.length - 1]?.isIntersecting ?? true;
      this.core.updateSurface(id, { visible: vis });
    });
    io.observe(el);
    this.observers.set(id, io);
  }

  private readonly lensFactory: LensFactory = async (target, params, zIndex) => {
    const mod = await import('liquid-gl');
    const fn = (mod.default ?? mod) as LiquidGlFn;
    if (typeof fn !== 'function') return null;
    const instance = this.zone.runOutsideAngular(() =>
      fn({ ...params, target, zIndex, interaction: 'none', tint: null, helper: false })
    ) as { destroy?: () => void } | { destroy?: () => void }[] | undefined;
    this.guardContexts();
    const list = Array.isArray(instance) ? instance : [instance];
    const handle: LensHandle = { destroy: () => list.forEach(l => l?.destroy?.()) };
    return handle;
  };

  private guardContexts(): void {
    document.querySelectorAll('canvas').forEach(c => {
      if (this.guarded.has(c)) return;
      this.guarded.add(c);
      c.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        this.contextLost.set(true);
        this.core.handleContextLost();
        this.setTier(1);
      });
    });
  }

  private destroyEngine(): void {
    this.stopLoop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.disposeAll();
    this.core.dispose();
  }
}
