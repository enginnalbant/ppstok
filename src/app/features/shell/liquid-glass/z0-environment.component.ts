import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SurfaceLayerService } from './surface-layer.service';
import { WallpaperEngine } from './wallpaper.engine';

/**
 * Independent Z0 Environment Layer.
 * Strictly pointer-events: none, aria-hidden, zero text/controls, zero Liquid Glass.
 */
@Component({
  selector: 'app-z0-environment',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      id="pp-z0-env"
      aria-hidden="true"
      data-lg-layer="Z0"
      class="fixed inset-0 pointer-events-none overflow-hidden"
      [style.z-index]="z0Index"
      [style.background-color]="wallpaper.runtimeState().preset.baseFillHex"
      [style.background-image]="wallpaper.runtimeState().effectiveBackgroundCss">
      <div
        class="absolute inset-0 lg-z0-ambient-p3"
        [class.lg-z0-drift]="wallpaper.runtimeState().driftActive">
      </div>
      @if (wallpaper.runtimeState().noiseOpacity > 0) {
        <div
          class="absolute inset-0"
          [style.background-image]="wallpaper.noiseTextureUri"
          [style.background-repeat]="'repeat'"
          [style.opacity]="wallpaper.runtimeState().noiseOpacity">
        </div>
      }
    </div>
  `
})
export class Z0EnvironmentComponent {
  readonly wallpaper = inject(WallpaperEngine);
  readonly z0Index = inject(SurfaceLayerService).resolveZIndex('Z0');
}
