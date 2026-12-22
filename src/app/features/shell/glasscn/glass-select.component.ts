import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassIconComponent } from './glass-icon.component';

export interface GlassSelectOption {
  readonly value: string;
  readonly label: string;
}

@Component({
  selector: 'app-glass-select',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative space-y-1">
      @if (label()) {
        <span class="block text-xs font-medium opacity-85">{{ label() }}</span>
      }
      <button
        type="button"
        ppGlassSurface="glass-control"
        surfaceLayer="Z2"
        surfaceRole="select-trigger"
        role="combobox"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="label() || placeholder()"
        [disabled]="disabled()"
        (click)="toggle()"
        (keydown.escape)="open.set(false)"
        class="w-full flex items-center justify-between gap-2 rounded-[var(--lg-radius-control)] px-2.5 py-1.5 text-xs text-left cursor-pointer">
        <span class="truncate">{{ selectedLabel() }}</span>
        <app-glass-icon name="chevron-down" [size]="14" class="opacity-70" />
      </button>

      @if (open()) {
        <div
          ppGlassSurface="glass-elevated"
          surfaceLayer="Z6"
          surfaceRole="select-listbox"
          role="listbox"
          class="absolute left-0 right-0 mt-1 rounded-[var(--lg-radius-card)] p-1 space-y-0.5 max-h-52 overflow-y-auto">
          @for (opt of options(); track opt.value) {
            <button
              type="button"
              role="option"
              [attr.aria-selected]="opt.value === value()"
              (click)="select(opt.value)"
              class="w-full flex items-center justify-between rounded-[var(--lg-radius-sm)] px-2.5 py-1.5 text-xs text-left cursor-pointer hover:bg-black/5">
              <span>{{ opt.label }}</span>
              @if (opt.value === value()) {
                <app-glass-icon name="check" [size]="14" />
              }
            </button>
          }
        </div>
      }
    </div>
  `
})
export class GlassSelectComponent {
  readonly label = input<string>('');
  readonly placeholder = input<string>('Seçiniz...');
  readonly options = input<readonly GlassSelectOption[]>([]);
  readonly value = input<string>('');
  readonly disabled = input<boolean>(false);
  readonly valueChange = output<string>();
  readonly open = signal(false);

  readonly selectedLabel = computed(() => {
    const hit = this.options().find(o => o.value === this.value());
    return hit ? hit.label : this.placeholder();
  });

  toggle(): void {
    if (!this.disabled()) this.open.update(v => !v);
  }

  select(val: string): void {
    this.valueChange.emit(val);
    this.open.set(false);
  }
}
