import {
  resolveLiquidBackend,
  type ComponentGlassVariant,
  type GpuProbeCapabilities,
  type LiquidRenderBackend,
  type LiquidTargetKind
} from '../design-system/liquid-lens-adapter.utils';

export type LiquidRenderModeSetting = 'auto' | 'css' | 'webgpu' | 'webgl2' | 'disabled';
export type LiquidLifecycleStatus = 'registered' | 'active' | 'fallback-css' | 'context-lost' | 'destroyed';

export const LIQUID_SURFACE_ALLOWLIST = new Set<string>([
  'shell.top-header', 'shell.bottom-dock', 'shell.window-titlebar',
  'shell.command-palette', 'shell.appearance-studio', 'shell.context-menu', 'shell.quick-surface'
]);

export interface LiquidLensConfig {
  readonly lensId: string;
  readonly surfaceKey: string;
  readonly targetKind: LiquidTargetKind;
  readonly variant: ComponentGlassVariant;
  readonly zIndex: number;
  readonly resolutionScale?: number;
  readonly aberration?: boolean;
  readonly tint?: string;
  readonly pointerTransparent?: boolean;
}

export interface LiquidLensState {
  readonly lensId: string;
  readonly surfaceKey: string;
  readonly activeEngine: LiquidRenderBackend;
  readonly effectiveVariant: ComponentGlassVariant;
  readonly status: LiquidLifecycleStatus;
  readonly resolutionScale: number;
  readonly aberration: boolean;
  readonly pointerTransparent: boolean;
  readonly zIndex: number;
  readonly tint?: string;
  readonly bounds: { x: number; y: number; width: number; height: number };
  readonly fallbackReason?: string;
}

/**
 * Shared LiquidLensManager for optional optical refraction on registered floating UI components.
 * Rejects structural layers (Z0..Z9) and unregistered surfaces; caps concurrent GPU lenses.
 */
export class LiquidLensManager {
  private readonly lenses = new Map<string, LiquidLensState>();
  private readonly maxConcurrentGpuLenses: number;
  private contextLost = false;
  private modeSetting: LiquidRenderModeSetting = 'auto';

  constructor(maxConcurrentGpuLenses = 3) {
    this.maxConcurrentGpuLenses = maxConcurrentGpuLenses;
  }

  setModeSetting(mode: LiquidRenderModeSetting): void {
    this.modeSetting = mode;
  }

  register(config: LiquidLensConfig, caps: GpuProbeCapabilities): LiquidLensState {
    if (config.targetKind === 'structural-layer') {
      throw new Error(`LiquidLensManager rejected '${config.lensId}': structural layers must never use liquid glass.`);
    }
    if (!LIQUID_SURFACE_ALLOWLIST.has(config.surfaceKey)) {
      throw new Error(`LiquidLensManager rejected '${config.lensId}': '${config.surfaceKey}' is not in LiquidSurfaceRegistry.`);
    }
    const resolved = this.resolveEngineForConfig(caps, this.getActiveGpuLensCount());
    const effectiveVariant: ComponentGlassVariant =
      resolved.engine === 'solid-opaque'
        ? 'solid'
        : resolved.engine === 'css-backdrop' && config.variant === 'liquid-refract'
          ? 'liquid'
          : config.variant;

    const state: LiquidLensState = {
      lensId: config.lensId,
      surfaceKey: config.surfaceKey,
      activeEngine: resolved.engine,
      effectiveVariant,
      status: resolved.status,
      resolutionScale: Math.min(Math.max(config.resolutionScale ?? 0.75, 0.25), 1),
      aberration: config.aberration ?? false,
      pointerTransparent: config.pointerTransparent ?? true,
      zIndex: config.zIndex,
      tint: config.tint,
      bounds: { x: 0, y: 0, width: 0, height: 0 },
      fallbackReason: resolved.reason
    };
    this.lenses.set(config.lensId, state);
    return state;
  }

  updateGeometry(lensId: string, bounds: { x: number; y: number; width: number; height: number }): LiquidLensState | null {
    const existing = this.lenses.get(lensId);
    if (!existing) return null;
    const next = { ...existing, bounds: { ...bounds } };
    this.lenses.set(lensId, next);
    return next;
  }

  changeZOrder(lensId: string, zIndex: number): LiquidLensState | null {
    const existing = this.lenses.get(lensId);
    if (!existing) return null;
    const next = { ...existing, zIndex };
    this.lenses.set(lensId, next);
    return next;
  }

  setTint(lensId: string, tint: string | undefined): LiquidLensState | null {
    const existing = this.lenses.get(lensId);
    if (!existing) return null;
    const next = { ...existing, tint };
    this.lenses.set(lensId, next);
    return next;
  }

  handleContextLost(): readonly LiquidLensState[] {
    this.contextLost = true;
    const updated: LiquidLensState[] = [];
    for (const [id, lens] of this.lenses.entries()) {
      const next: LiquidLensState = {
        ...lens,
        activeEngine: 'css-backdrop',
        effectiveVariant: lens.effectiveVariant === 'liquid-refract' ? 'liquid' : lens.effectiveVariant,
        status: 'context-lost',
        fallbackReason: 'GPU bağlamı kayboldu; CSS cam geri dönüşü etkin.'
      };
      this.lenses.set(id, next);
      updated.push(next);
    }
    return updated;
  }

  destroy(lensId: string): boolean { return this.lenses.delete(lensId); }
  destroyAll(): void { this.lenses.clear(); }
  getActiveCount(): number { return this.lenses.size; }

  getActiveGpuLensCount(): number {
    let count = 0;
    for (const lens of this.lenses.values()) {
      if (lens.activeEngine === 'webgpu' || lens.activeEngine === 'webgl2' || lens.activeEngine === 'webgl') count += 1;
    }
    return count;
  }

  private resolveEngineForConfig(
    caps: GpuProbeCapabilities,
    activeGpuCount: number
  ): { engine: LiquidRenderBackend; status: LiquidLifecycleStatus; reason?: string } {
    const cssOrSolid: LiquidRenderBackend = caps.backdropFilter ? 'css-backdrop' : 'solid-opaque';
    if (this.modeSetting === 'disabled' || caps.capabilityMode === 'reduced-a11y') {
      return { engine: 'solid-opaque', status: 'fallback-css', reason: 'Sıvı cam kapalı veya erişilebilirlik modu etkin.' };
    }
    if (this.contextLost) return { engine: 'css-backdrop', status: 'context-lost', reason: 'GPU bağlamı kayboldu.' };
    if (this.modeSetting === 'css') return { engine: cssOrSolid, status: 'fallback-css', reason: 'CSS cam modu seçili.' };
    if (activeGpuCount >= this.maxConcurrentGpuLenses) {
      return { engine: cssOrSolid, status: 'fallback-css', reason: 'Eşzamanlı GPU lens bütçesi doldu.' };
    }
    const backend = resolveLiquidBackend(caps);
    if ((this.modeSetting === 'webgpu' && backend !== 'webgpu') || (this.modeSetting === 'webgl2' && backend !== 'webgl2' && backend !== 'webgpu')) {
      return { engine: cssOrSolid, status: 'fallback-css', reason: 'Seçilen GPU arka ucu desteklenmiyor.' };
    }
    return { engine: backend, status: backend === 'webgpu' || backend === 'webgl2' || backend === 'webgl' ? 'active' : 'fallback-css' };
  }
}
