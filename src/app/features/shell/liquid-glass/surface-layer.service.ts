import { Injectable, signal } from '@angular/core';
import type { GlassMaterialProfile } from './liquid-glass-tokens.utils';
import {
  SurfaceRegistryEngine,
  resolveLayerZIndex,
  resolveOverlayLayer,
  type OverlayKind,
  type RegisteredSurface,
  type ZLayerSlot
} from './surface-layer.utils';

@Injectable({ providedIn: 'root' })
export class SurfaceLayerService {
  private readonly registry = new SurfaceRegistryEngine();
  private readonly version = signal(0);

  readonly registryVersion = this.version.asReadonly();

  resolveZIndex(layer: ZLayerSlot, localOffset = 0): number {
    return resolveLayerZIndex(layer, localOffset);
  }

  resolveOverlay(kind: OverlayKind): { layer: ZLayerSlot; zIndex: number } {
    return resolveOverlayLayer(kind);
  }

  registerSurface(input: {
    surfaceId: string;
    role: string;
    profile: GlassMaterialProfile;
    layer: ZLayerSlot;
    parentId?: string | null;
    businessCritical?: boolean;
  }): RegisteredSurface {
    const rec = this.registry.register(input);
    this.version.update(v => v + 1);
    return rec;
  }

  unregisterSurface(surfaceId: string): void {
    if (this.registry.unregister(surfaceId)) {
      this.version.update(v => v + 1);
    }
  }

  listSurfaces(): readonly RegisteredSurface[] {
    this.version();
    return this.registry.list();
  }

  getActiveGpuCandidates(maxCount = 3): readonly RegisteredSurface[] {
    this.version();
    return this.registry.getActiveGpuCandidates(maxCount);
  }
}
