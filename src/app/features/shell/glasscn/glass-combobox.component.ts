import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassFocusRingDirective } from './glass-focus-ring.directive';
import type { GlassChoiceOption } from './glass-form-controls.component';
import { GlassIconComponent } from './glass-icon.component';

@Component({
  selector: 'pp-glass-combobox',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative space-y-1">
      @if (label()) {
        <span class="block text-xs font-semibold text-[var(--lg-text-secondary)]">{{ label() }}</span>
      }
      <div ppGlassSurface="glass-control" surfaceRole="glass-combobox-input" class="flex items-center gap-1.5 px-2.5 min-h-[40px] rounded-[var(--lg-radius-control)]">
        <app-glass-icon name="search" [size]="14" />
        <input
          type="text"
          role="combobox"
          ppGlassFocusRing
          [attr.aria-expanded]="open()"
          [attr.aria-label]="label() || placeholder()"
          [placeholder]="placeholder()"
          [value]="query()"
          class="flex-1 bg-transparent text-xs outline-none text-[var(--lg-text-primary)]"
          (focus)="open.set(true)"
          (input)="onInput($any($event.target).value)"
          (keydown)="onKeydown($event)"
        />
      </div>
      @if (open()) {
        <ul
          ppGlassSurface="glass-elevated"
          surfaceRole="glass-combobox-list"
          surfaceLayer="Z6"
          role="listbox"
          class="absolute left-0 right-0 mt-1 max-h-44 overflow-auto rounded-[var(--lg-radius-card)] p-1 space-y-0.5"
        >
          @for (opt of filtered(); track opt.value; let i = $index) {
            <li
              role="option"
              [attr.aria-selected]="value() === opt.value"
              class="px-2.5 py-1.5 text-xs rounded-[var(--lg-radius-sm)] cursor-pointer flex items-center justify-between"
              [class.font-semibold]="i === activeIndex() || value() === opt.value"
              (mousedown)="pick(opt)"
            >
              <span>{{ opt.label }}</span>
              @if (value() === opt.value) { <app-glass-icon name="check" [size]="14" /> }
            </li>
          } @empty {
            <li class="px-2.5 py-2 text-xs text-[var(--lg-text-muted)]">Eşleşen kayıt yok</li>
          }
        </ul>
      }
    </div>
  `
})
export class GlassComboboxComponent {
  readonly label = input<string>('');
  readonly placeholder = input<string>('Ara ve seç...');
  readonly options = input<readonly GlassChoiceOption[]>([]);
  readonly value = model<string>('');
  readonly query = signal('');
  readonly open = signal(false);
  readonly activeIndex = signal(0);

  readonly filtered = computed(() => {
    const q = this.query().trim().toLocaleLowerCase('tr');
    return q ? this.options().filter(o => o.label.toLocaleLowerCase('tr').includes(q)) : this.options();
  });

  onInput(text: string): void {
    this.query.set(text);
    this.open.set(true);
    this.activeIndex.set(0);
  }

  pick(opt: GlassChoiceOption): void {
    this.value.set(opt.value);
    this.query.set(opt.label);
    this.open.set(false);
  }

  onKeydown(ev: KeyboardEvent): void {
    const list = this.filtered();
    if (ev.key === 'Escape') { this.open.set(false); return; }
    if (ev.key === 'ArrowDown' && list.length) { ev.preventDefault(); this.open.set(true); this.activeIndex.update(i => (i + 1) % list.length); }
    else if (ev.key === 'ArrowUp' && list.length) { ev.preventDefault(); this.activeIndex.update(i => (i - 1 + list.length) % list.length); }
    else if (ev.key === 'Enter' && this.open() && list[this.activeIndex()]) { ev.preventDefault(); this.pick(list[this.activeIndex()]); }
  }
}
