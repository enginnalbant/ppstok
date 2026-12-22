import { DestroyRef, Directive, computed, effect, inject, input } from '@angular/core';
import type { GlassMaterialProfile } from './liquid-glass-tokens.utils';
import { SurfaceLayerService } from './surface-layer.service';
import type { ZLayerSlot } from './surface-layer.utils';

let nextSurfaceSeq = 0;

/**
 * Applies a single-source Liquid Glass profile class (.lg-profile-*) or business-critical
 * opaque CSS surface (.lg-surface-opaque-critical), assigns z-index via LayerEngine,
 * and registers/unregisters with SurfaceLayerService via DestroyRef.
 */
@Directive({
  selector: '[ppGlassSurface]',
  standalone: true,
  host: {
    '[class]': 'hostClasses()',
    '[style.z-index]': 'resolvedZIndex()',
    '[attr.data-lg-profile]': 'ppGlassSurface()',
    '[attr.data-lg-layer]': 'surfaceLayer()',
    '[attr.data-lg-critical]': 'businessCritical()'
  }
})
export class GlassSurfaceDirective {
  private readonly surfaceLayerSvc = inject(SurfaceLayerService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly autoId = `lg-surface-${++nextSurfaceSeq}`;

  readonly ppGlassSurface = input<GlassMaterialProfile>('glass-standard');
  readonly surfaceId = input<string | null>(null);
  readonly surfaceRole = input<string>('panel');
  readonly surfaceLayer = input<ZLayerSlot>('Z2');
  readonly layerOffset = input<number>(0);
  readonly parentSurfaceId = input<string | null>(null);
  readonly businessCritical = input<boolean>(false);

  readonly resolvedZIndex = computed(() =>
    this.surfaceLayerSvc.resolveZIndex(this.surfaceLayer(), this.layerOffset())
  );

  readonly hostClasses = computed(() =>
    this.businessCritical()
      ? 'lg-surface lg-surface-opaque-critical'
      : `lg-surface lg-profile-${this.ppGlassSurface()}`
  );

  constructor() {
    effect(() => {
      const id = this.surfaceId() ?? this.autoId;
      this.surfaceLayerSvc.registerSurface({
        surfaceId: id,
        role: this.surfaceRole(),
        profile: this.ppGlassSurface(),
        layer: this.surfaceLayer(),
        parentId: this.parentSurfaceId(),
        businessCritical: this.businessCritical()
      });
    });

    this.destroyRef.onDestroy(() => {
      const id = this.surfaceId() ?? this.autoId;
      this.surfaceLayerSvc.unregisterSurface(id);
    });
  }
}
