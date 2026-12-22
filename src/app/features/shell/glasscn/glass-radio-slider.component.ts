import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassFocusRingDirective } from './glass-focus-ring.directive';
import type { GlassChoiceOption } from './glass-form-controls.component';

@Component({
  selector: 'pp-glass-radio-group',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="radiogroup" [attr.aria-label]="ariaLabel()" class="flex flex-wrap gap-2" (keydown)="onKeydown($event)">
      @for (opt of options(); track opt.value) {
        <button
          type="button"
          role="radio"
          ppGlassSurface="glass-control"
          surfaceRole="glass-radio"
          ppGlassFocusRing
          [attr.aria-checked]="value() === opt.value"
          [disabled]="disabled() || !!opt.disabled"
          class="inline-flex items-center gap-2 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-[var(--lg-radius-control)]"
          [class.font-semibold]="value() === opt.value"
          (click)="select(opt)"
        >
          <span class="w-3 h-3 rounded-full border border-current inline-flex items-center justify-center">
            @if (value() === opt.value) { <span class="w-1.5 h-1.5 rounded-full bg-current"></span> }
          </span>
          <span>{{ opt.label }}</span>
        </button>
      }
    </div>
  `
})
export class GlassRadioGroupComponent {
  readonly ariaLabel = input<string>('Seçenek grubu');
  readonly options = input<readonly GlassChoiceOption[]>([]);
  readonly disabled = input<boolean>(false);
  readonly value = model<string>('');

  select(opt: GlassChoiceOption): void {
    if (!this.disabled() && !opt.disabled) this.value.set(opt.value);
  }

  onKeydown(ev: KeyboardEvent): void {
    const enabled = this.options().filter(o => !o.disabled);
    if (enabled.length === 0) return;
    const idx = Math.max(0, enabled.findIndex(o => o.value === this.value()));
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      this.value.set(enabled[(idx + 1) % enabled.length].value);
    } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      this.value.set(enabled[(idx - 1 + enabled.length) % enabled.length].value);
    }
  }
}

@Component({
  selector: 'pp-glass-slider',
  standalone: true,
  imports: [GlassFocusRingDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="block space-y-1">
      <div class="flex items-center justify-between text-xs">
        <span class="font-semibold text-[var(--lg-text-secondary)]">{{ label() }}</span>
        <span class="font-semibold lg-tabular-nums text-[var(--lg-text-primary)]">{{ value() }}{{ unit() }}</span>
      </div>
      <input
        type="range"
        ppGlassFocusRing
        [min]="min()"
        [max]="max()"
        [step]="step()"
        [disabled]="disabled()"
        [value]="value()"
        [attr.aria-label]="label()"
        class="w-full accent-[var(--lg-focus-ring-color)] cursor-pointer"
        (input)="value.set(+$any($event.target).value)"
      />
    </label>
  `
})
export class GlassSliderComponent {
  readonly label = input<string>('');
  readonly unit = input<string>('');
  readonly min = input<number>(0);
  readonly max = input<number>(100);
  readonly step = input<number>(1);
  readonly disabled = input<boolean>(false);
  readonly value = model<number>(50);
}
