import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';

@Component({
  selector: 'app-glass-popover',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative inline-block">
      <button
        type="button"
        ppGlassSurface="glass-control"
        surfaceLayer="Z2"
        surfaceRole="popover-trigger"
        [attr.aria-expanded]="open()"
        (click)="open.set(!open())"
        (keydown.escape)="open.set(false)"
        class="px-3 py-1.5 rounded-[var(--lg-radius-control)] text-xs font-medium cursor-pointer">
        {{ triggerLabel() }}
      </button>

      @if (open()) {
        <div
          ppGlassSurface="glass-elevated"
          surfaceLayer="Z6"
          surfaceRole="popover-panel"
          role="dialog"
          [attr.aria-label]="triggerLabel()"
          class="absolute left-0 mt-2 w-64 rounded-[var(--lg-radius-card)] p-3 text-xs space-y-1.5">
          <ng-content />
        </div>
      }
    </div>
  `
})
export class GlassPopoverComponent {
  readonly triggerLabel = input<string>('Detaylar');
  readonly open = signal(false);
}
