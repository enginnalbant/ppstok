import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { SurfaceLayerService } from '../liquid-glass/surface-layer.service';
import { GlassIconComponent } from './glass-icon.component';
import { GlassToastService, type GlassToastTone } from './glass-toast.service';

@Component({
  selector: 'app-glass-toast-host',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      aria-live="polite"
      aria-atomic="false"
      class="fixed bottom-4 right-4 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] pointer-events-none"
      [style.z-index]="layers.resolveOverlay('toast').zIndex">
      @for (toast of toastSvc.toasts(); track toast.id) {
        <div
          ppGlassSurface="glass-floating"
          surfaceLayer="Z9"
          surfaceRole="toast"
          role="status"
          class="pointer-events-auto rounded-[var(--lg-radius-card)] px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
          <app-glass-icon [name]="iconForTone(toast.tone)" [size]="16" class="mt-0.5 shrink-0" />
          <div class="flex-1 min-w-0">
            <p class="font-semibold">{{ toast.title }}</p>
            @if (toast.message) {
              <p class="opacity-75 mt-0.5">{{ toast.message }}</p>
            }
          </div>
          <button
            type="button"
            aria-label="Bildirimi kapat"
            (click)="toastSvc.dismiss(toast.id)"
            class="p-0.5 rounded hover:bg-black/5 cursor-pointer">
            <app-glass-icon name="x" [size]="14" />
          </button>
        </div>
      }
    </div>
  `
})
export class GlassToastHostComponent {
  readonly toastSvc = inject(GlassToastService);
  readonly layers = inject(SurfaceLayerService);

  iconForTone(tone: GlassToastTone): string {
    if (tone === 'success') return 'check-circle';
    if (tone === 'warning') return 'alert-triangle';
    if (tone === 'error') return 'alert-circle';
    return 'info';
  }
}
