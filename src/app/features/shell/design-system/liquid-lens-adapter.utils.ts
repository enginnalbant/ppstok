import type { VisualCapabilityMode } from '../logic/shell-governance-guard.utils';

export type LiquidRenderBackend = 'webgpu' | 'webgl2' | 'webgl' | 'css-backdrop' | 'solid-opaque';
export type LiquidTargetKind = 'component' | 'structural-layer';
export type ComponentGlassVariant = 'clear' | 'frosted' | 'subtle' | 'liquid' | 'liquid-refract' | 'solid';

export interface LiquidLensRegistration {
  readonly lensId: string;
  readonly componentSelector: string;
  readonly targetKind: LiquidTargetKind;
  readonly variant: ComponentGlassVariant;
  readonly zIndex: number;
  readonly tint?: string;
}

export interface LiquidLensHandle {
  readonly lensId: string;
  readonly backend: LiquidRenderBackend;
  readonly effectiveVariant: ComponentGlassVariant;
  readonly destroy: () => void;
}

export interface GpuProbeCapabilities {
  readonly webgpu: boolean;
  readonly webgl2: boolean;
  readonly webgl: boolean;
  readonly backdropFilter: boolean;
  readonly capabilityMode: VisualCapabilityMode;
}

/**
 * Resolves the liquidGL v3 fallback chain:
 * webgpu -> webgl2 -> webgl -> css-backdrop -> solid-opaque.
 * References: references/frontend-design/liquidGL/package/README.md, ADR-008.
 */
export function resolveLiquidBackend(caps: GpuProbeCapabilities): LiquidRenderBackend {
  if (caps.capabilityMode === 'reduced-a11y') return 'solid-opaque';
  if (caps.capabilityMode === 'gpu-enhanced') {
    if (caps.webgpu) return 'webgpu';
    if (caps.webgl2) return 'webgl2';
    if (caps.webgl) return 'webgl';
  }
  return caps.backdropFilter ? 'css-backdrop' : 'solid-opaque';
}

/**
 * Registry-governed LiquidLensAdapter.
 * Enforces:
 *   1. Structural layers (Z0..Z9) are NEVER allowed to register as liquidGL lenses.
 *   2. Only explicitly registered UI components mounted on top of layers may attach a lens.
 *   3. Shared canvas / deterministic teardown with zero leaked handles.
 */
export class LiquidLensAdapter {
  private readonly activeLenses = new Map<string, LiquidLensRegistration>();

  register(reg: LiquidLensRegistration, caps: GpuProbeCapabilities): LiquidLensHandle {
    if (reg.targetKind === 'structural-layer') {
      throw new Error(`LiquidLensAdapter rejected '${reg.lensId}': structural layers cannot use liquid glass; register a mounted UI component instead.`);
    }
    const backend = resolveLiquidBackend(caps);
    const effectiveVariant: ComponentGlassVariant =
      backend === 'solid-opaque'
        ? 'solid'
        : backend === 'css-backdrop' && reg.variant === 'liquid-refract'
          ? 'liquid'
          : reg.variant;

    this.activeLenses.set(reg.lensId, reg);
    return {
      lensId: reg.lensId,
      backend,
      effectiveVariant,
      destroy: () => {
        this.activeLenses.delete(reg.lensId);
      }
    };
  }

  getActiveCount(): number {
    return this.activeLenses.size;
  }

  destroyAll(): void {
    this.activeLenses.clear();
  }
}
