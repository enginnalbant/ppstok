import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';

@Component({
  selector: 'pp-glass-tooltip',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(keydown.escape)': 'visible.set(false)'
  },
  template: `
    <span
      class="relative inline-flex"
      (mouseenter)="visible.set(true)"
      (mouseleave)="visible.set(false)"
      (focusin)="visible.set(true)"
      (focusout)="visible.set(false)"
    >
      <ng-content />
      @if (visible() && text()) {
        <span
          ppGlassSurface="glass-elevated"
          surfaceRole="glass-tooltip"
          surfaceLayer="Z7"
          role="tooltip"
          [class]="position() === 'bottom'
            ? 'absolute left-1/2 -translate-x-1/2 top-full mt-1.5 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap rounded-[var(--lg-radius-sm)] pointer-events-none'
            : 'absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap rounded-[var(--lg-radius-sm)] pointer-events-none'"
        >
          {{ text() }}
        </span>
      }
    </span>
  `
})
export class GlassTooltipComponent {
  readonly text = input<string>('');
  readonly position = input<'top' | 'bottom'>('top');
  readonly visible = signal(false);
}
