import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { SurfaceLayerService } from '../liquid-glass/surface-layer.service';
import { GlassIconComponent } from './glass-icon.component';

@Component({
  selector: 'app-glass-dialog',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()'
  },
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 flex items-center justify-center p-4"
        [style.z-index]="layers.resolveOverlay('modal').zIndex"
        style="background: rgba(15, 23, 42, 0.18);"
        (click)="closed.emit()">
        <div
          ppGlassSurface="glass-modal"
          surfaceLayer="Z8"
          surfaceRole="dialog"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="title()"
          class="w-full max-w-md rounded-[var(--lg-radius-modal)] p-5 space-y-4"
          (click)="$event.stopPropagation()">
          <header class="flex items-center justify-between gap-3">
            <h2 class="text-sm font-semibold">{{ title() }}</h2>
            <button
              type="button"
              aria-label="Kapat"
              (click)="closed.emit()"
              class="p-1 rounded-lg hover:bg-black/5 cursor-pointer">
              <app-glass-icon name="x" [size]="16" />
            </button>
          </header>
          <div class="text-xs leading-relaxed">
            <ng-content />
          </div>
          <footer class="flex items-center justify-end gap-2">
            <ng-content select="[dialogActions]" />
          </footer>
        </div>
      </div>
    }
  `
})
export class GlassDialogComponent {
  readonly layers = inject(SurfaceLayerService);
  readonly open = input<boolean>(false);
  readonly title = input<string>('Onay');
  readonly closed = output<void>();

  onEscape(): void {
    if (this.open()) this.closed.emit();
  }
}
