import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassFocusRingDirective } from './glass-focus-ring.directive';
import { GlassIconComponent } from './glass-icon.component';
import { GlassStateLayerDirective } from './glass-state-layer.directive';

export interface GlassChoiceOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

@Component({
  selector: 'pp-glass-textarea',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective, GlassStateLayerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="block space-y-1">
      @if (label()) {
        <span class="block text-xs font-semibold text-[var(--lg-text-secondary)]">{{ label() }}</span>
      }
      <textarea
        ppGlassSurface="glass-control"
        surfaceRole="glass-textarea"
        ppGlassFocusRing
        ppGlassStateLayer
        [disabled]="disabled()"
        [error]="!!errorText()"
        [rows]="rows()"
        [placeholder]="placeholder()"
        [value]="value()"
        [attr.aria-invalid]="!!errorText()"
        class="w-full px-3 py-2 text-xs rounded-[var(--lg-radius-control)] bg-transparent text-[var(--lg-text-primary)] outline-none resize-y"
        (input)="value.set($any($event.target).value)"
      ></textarea>
      @if (errorText()) {
        <p role="alert" class="text-[11px] font-medium text-[var(--pp-danger)]">{{ errorText() }}</p>
      }
    </label>
  `
})
export class GlassTextareaComponent {
  readonly label = input<string>('');
  readonly placeholder = input<string>('');
  readonly rows = input<number>(3);
  readonly disabled = input<boolean>(false);
  readonly errorText = input<string>('');
  readonly value = model<string>('');
}

@Component({
  selector: 'pp-glass-checkbox',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective, GlassStateLayerDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      role="checkbox"
      [attr.aria-checked]="checked()"
      [disabled]="disabled()"
      ppGlassFocusRing
      ppGlassStateLayer
      [selected]="checked()"
      [disabled]="disabled()"
      class="inline-flex items-center gap-2 text-xs font-medium text-[var(--lg-text-primary)] rounded-[var(--lg-radius-sm)] px-1"
      (click)="toggle()"
    >
      <span
        ppGlassSurface="glass-control"
        surfaceRole="glass-checkbox-box"
        class="w-4 h-4 rounded-[4px] inline-flex items-center justify-center shrink-0"
      >
        @if (checked()) { <app-glass-icon name="check" [size]="14" /> }
      </span>
      <span>{{ label() }}</span>
    </button>
  `
})
export class GlassCheckboxComponent {
  readonly label = input<string>('');
  readonly disabled = input<boolean>(false);
  readonly checked = model<boolean>(false);

  toggle(): void {
    if (!this.disabled()) this.checked.update(v => !v);
  }
}
