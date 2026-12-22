import type { GlassMaterialProfile } from './liquid-glass-tokens.utils';

export type ZLayerSlot = 'Z0' | 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5' | 'Z6' | 'Z7' | 'Z8' | 'Z9';
export type OverlayKind = 'dropdown' | 'popover' | 'context-menu' | 'tooltip' | 'modal' | 'drawer' | 'toast';

export const Z_LAYER_INDEX_MAP: Readonly<Record<ZLayerSlot, number>> = {
  Z0: 0,    // wallpaper
  Z1: 10,   // çalışma alanı tuvali
  Z2: 100,  // pencereler
  Z3: 200,  // odaktaki pencere
  Z4: 300,  // yüzen paneller
  Z5: 400,  // header / dock
  Z6: 500,  // dropdown / popover / context menu
  Z7: 600,  // tooltip
  Z8: 700,  // modal / drawer / scrim
  Z9: 800   // toast / sistem bildirimi
};

export const OVERLAY_LAYER_MAP: Readonly<Record<OverlayKind, ZLayerSlot>> = {
  dropdown: 'Z6',
  popover: 'Z6',
  'context-menu': 'Z6',
  tooltip: 'Z7',
  modal: 'Z8',
  drawer: 'Z8',
  toast: 'Z9'
};

export function resolveLayerZIndex(layer: ZLayerSlot, localOffset = 0): number {
  const base = Z_LAYER_INDEX_MAP[layer];
  const clampedOffset = Math.min(Math.max(Math.trunc(localOffset), 0), 89);
  return base + clampedOffset;
}

export function resolveOverlayLayer(kind: OverlayKind): { layer: ZLayerSlot; zIndex: number } {
  const layer = OVERLAY_LAYER_MAP[kind];
  return { layer, zIndex: Z_LAYER_INDEX_MAP[layer] };
}

export interface RegisteredSurface {
  readonly surfaceId: string;
  readonly role: string;
  readonly profile: GlassMaterialProfile;
  readonly layer: ZLayerSlot;
  readonly parentId: string | null;
  readonly depth: number;
  readonly businessCritical: boolean;
  readonly renderPath: 'css-opaque-critical' | 'css-glass';
  readonly liquidGlCandidate: boolean;
}

const GPU_ELIGIBLE_PROFILES = new Set<GlassMaterialProfile>([
  'glass-floating',
  'glass-toolbar',
  'glass-prominent'
]);

/**
 * Pure SurfaceEngine registry: tracks parent-child nesting depth, enforces
 * business-critical CSS-only rule (never WebGL), and exposes GPU candidates for Phase 4.
 */
export class SurfaceRegistryEngine {
  private readonly surfaces = new Map<string, RegisteredSurface>();

  register(input: {
    surfaceId: string;
    role: string;
    profile: GlassMaterialProfile;
    layer: ZLayerSlot;
    parentId?: string | null;
    businessCritical?: boolean;
  }): RegisteredSurface {
    if (input.layer === 'Z0') {
      throw new Error(`SurfaceEngine rejected '${input.surfaceId}': Z0 wallpaper katmanına cam bileşeni kaydedilemez.`);
    }
    const parentId = input.parentId ?? null;
    const parent = parentId ? this.surfaces.get(parentId) : undefined;
    const depth = parent ? parent.depth + 1 : 0;
    const businessCritical = Boolean(input.businessCritical);

    const record: RegisteredSurface = {
      surfaceId: input.surfaceId,
      role: input.role,
      profile: input.profile,
      layer: input.layer,
      parentId,
      depth,
      businessCritical,
      renderPath: businessCritical ? 'css-opaque-critical' : 'css-glass',
      liquidGlCandidate: !businessCritical && depth === 0 && GPU_ELIGIBLE_PROFILES.has(input.profile)
    };
    this.surfaces.set(input.surfaceId, record);
    return record;
  }

  unregister(surfaceId: string): boolean {
    return this.surfaces.delete(surfaceId);
  }

  get(surfaceId: string): RegisteredSurface | undefined {
    return this.surfaces.get(surfaceId);
  }

  list(): readonly RegisteredSurface[] {
    return [...this.surfaces.values()];
  }

  getActiveGpuCandidates(maxCount = 3): readonly RegisteredSurface[] {
    return this.list()
      .filter(s => s.liquidGlCandidate)
      .slice(0, maxCount);
  }

  clear(): void {
    this.surfaces.clear();
  }
}
