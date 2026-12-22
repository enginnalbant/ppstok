import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';

@Component({
  selector: 'app-glass-switch',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="inline-flex items-center gap-2.5 text-xs cursor-pointer select-none" [class.opacity-50]="disabled()">
      <button
        type="button"
        role="switch"
        ppGlassSurface="glass-control"
        surfaceLayer="Z2"
        surfaceRole="switch"
        [attr.aria-checked]="checked()"
        [attr.aria-label]="label()"
        [disabled]="disabled()"
        (click)="toggle()"
        class="w-10 h-6 rounded-full p-0.5 flex items-center transition-colors"
        [class.justify-end]="checked()"
        [class.justify-start]="!checked()">
        <span
          class="block w-4 h-4 rounded-full shadow-sm transition-transform"
          [class.bg-blue-600]="checked()"
          [class.bg-slate-400]="!checked()">
        </span>
      </button>
      @if (label()) {
        <span class="font-medium">{{ label() }}</span>
      }
    </label>
  `
})
export class GlassSwitchComponent {
  readonly label = input<string>('');
  readonly checked = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly checkedChange = output<boolean>();

  toggle(): void {
    if (!this.disabled()) this.checkedChange.emit(!this.checked());
  }
}
