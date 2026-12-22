import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassFocusRingDirective } from './glass-focus-ring.directive';
import type { GlassChoiceOption } from './glass-form-controls.component';

@Component({
  selector: 'pp-glass-form-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-1">
      @if (label()) {
        <label class="block text-xs font-semibold text-[var(--lg-text-secondary)]">
          {{ label() }}
          @if (required()) { <span class="text-[var(--pp-danger)]" aria-hidden="true">*</span> }
        </label>
      }
      <ng-content />
      @if (errorText()) {
        <p role="alert" class="text-[11px] font-medium text-[var(--pp-danger)]">{{ errorText() }}</p>
      } @else if (hintText()) {
        <p class="text-[11px] text-[var(--lg-text-muted)]">{{ hintText() }}</p>
      }
    </div>
  `
})
export class GlassFormFieldComponent {
  readonly label = input<string>('');
  readonly hintText = input<string>('');
  readonly errorText = input<string>('');
  readonly required = input<boolean>(false);
}

@Component({
  selector: 'pp-glass-segmented',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-subtle"
      surfaceRole="glass-segmented"
      role="radiogroup"
      [attr.aria-label]="ariaLabel()"
      class="inline-flex items-center gap-1 p-1 rounded-[var(--lg-radius-control)]"
      (keydown)="onKeydown($event)"
    >
      @for (opt of options(); track opt.value) {
        <button
          type="button"
          role="radio"
          ppGlassFocusRing
          [attr.aria-checked]="value() === opt.value"
          [disabled]="!!opt.disabled"
          class="px-3 py-1.5 min-h-[32px] text-xs font-medium rounded-[var(--lg-radius-sm)] transition"
          [class.lg-profile-glass-control]="value() === opt.value"
          [class.font-semibold]="value() === opt.value"
          (click)="value.set(opt.value)"
        >
          {{ opt.label }}
        </button>
      }
    </div>
  `
})
export class GlassSegmentedControlComponent {
  readonly ariaLabel = input<string>('Segment seçimi');
  readonly options = input<readonly GlassChoiceOption[]>([]);
  readonly value = model<string>('');

  onKeydown(ev: KeyboardEvent): void {
    const list = this.options().filter(o => !o.disabled);
    if (list.length === 0) return;
    const idx = Math.max(0, list.findIndex(o => o.value === this.value()));
    if (ev.key === 'ArrowRight') { ev.preventDefault(); this.value.set(list[(idx + 1) % list.length].value); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); this.value.set(list[(idx - 1 + list.length) % list.length].value); }
    else if (ev.key === 'Home') { ev.preventDefault(); this.value.set(list[0].value); }
    else if (ev.key === 'End') { ev.preventDefault(); this.value.set(list[list.length - 1].value); }
  }
}

@Component({
  selector: 'pp-glass-datepicker',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="block space-y-1">
      @if (label()) {
        <span class="block text-xs font-semibold text-[var(--lg-text-secondary)]">{{ label() }}</span>
      }
      <input
        type="date"
        ppGlassSurface="glass-control"
        surfaceRole="glass-datepicker"
        ppGlassFocusRing
        [disabled]="disabled()"
        [min]="min() || null"
        [max]="max() || null"
        [value]="value()"
        class="w-full px-3 min-h-[40px] text-xs lg-tabular-nums rounded-[var(--lg-radius-control)] text-[var(--lg-text-primary)] outline-none"
        (input)="value.set($any($event.target).value)"
      />
    </label>
  `
})
export class GlassDatePickerComponent {
  readonly label = input<string>('Tarih');
  readonly min = input<string>('');
  readonly max = input<string>('');
  readonly disabled = input<boolean>(false);
  readonly value = model<string>('');
}
