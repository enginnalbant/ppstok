import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassFocusRingDirective } from './glass-focus-ring.directive';
import { GlassIconComponent } from './glass-icon.component';
import type { HybridIconName } from './hybrid-icon-registry.utils';

export interface GlassMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: HybridIconName;
  readonly shortcut?: string;
  readonly danger?: boolean;
  readonly disabled?: boolean;
}

@Component({
  selector: 'pp-glass-dropdown',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative inline-block" (keydown)="onKeydown($event)">
      <button
        type="button"
        ppGlassSurface="glass-control"
        surfaceRole="glass-dropdown-trigger"
        ppGlassFocusRing
        aria-haspopup="menu"
        [attr.aria-expanded]="open()"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-[var(--lg-radius-control)]"
        (click)="toggle()"
      >
        <span>{{ triggerLabel() }}</span>
        <app-glass-icon name="chevron-down" [size]="14" />
      </button>
      @if (open()) {
        <div
          ppGlassSurface="glass-elevated"
          surfaceRole="glass-dropdown-menu"
          surfaceLayer="Z6"
          role="menu"
          [attr.aria-label]="triggerLabel()"
          class="absolute left-0 mt-1.5 min-w-[200px] p-1 rounded-[var(--lg-radius-card)] space-y-0.5"
        >
          @for (item of items(); track item.id; let i = $index) {
            <button
              type="button"
              role="menuitem"
              ppGlassFocusRing
              [disabled]="!!item.disabled"
              class="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs text-left rounded-[var(--lg-radius-sm)] transition"
              [class.font-semibold]="i === activeIndex()"
              [class.text-[var(--pp-danger)]]="!!item.danger"
              (click)="selectItem(item)"
            >
              <span class="inline-flex items-center gap-2">
                @if (item.icon) { <app-glass-icon [name]="item.icon" [size]="14" /> }
                <span>{{ item.label }}</span>
              </span>
              @if (item.shortcut) { <kbd class="text-[10px] opacity-65">{{ item.shortcut }}</kbd> }
            </button>
          }
        </div>
      }
    </div>
  `
})
export class GlassDropdownMenuComponent {
  readonly triggerLabel = input<string>('İşlemler');
  readonly items = input<readonly GlassMenuItem[]>([]);
  readonly selected = output<GlassMenuItem>();
  readonly open = signal(false);
  readonly activeIndex = signal(0);

  toggle(): void {
    this.open.update(v => !v);
    this.activeIndex.set(0);
  }

  selectItem(item: GlassMenuItem): void {
    if (item.disabled) return;
    this.open.set(false);
    this.selected.emit(item);
  }

  onKeydown(ev: KeyboardEvent): void {
    if (!this.open()) return;
    const list = this.items().filter(i => !i.disabled);
    if (ev.key === 'Escape') { ev.preventDefault(); this.open.set(false); }
    else if (ev.key === 'ArrowDown' && list.length) { ev.preventDefault(); this.activeIndex.update(i => (i + 1) % list.length); }
    else if (ev.key === 'ArrowUp' && list.length) { ev.preventDefault(); this.activeIndex.update(i => (i - 1 + list.length) % list.length); }
    else if (ev.key === 'Home') { ev.preventDefault(); this.activeIndex.set(0); }
    else if (ev.key === 'End' && list.length) { ev.preventDefault(); this.activeIndex.set(list.length - 1); }
    else if (ev.key === 'Enter' && list[this.activeIndex()]) { ev.preventDefault(); this.selectItem(list[this.activeIndex()]); }
  }
}

@Component({
  selector: 'pp-glass-context-menu',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    @if (open()) {
      <div
        ppGlassSurface="glass-elevated"
        surfaceRole="glass-context-menu"
        surfaceLayer="Z6"
        role="menu"
        [attr.aria-label]="ariaLabel()"
        class="fixed min-w-[200px] p-1 rounded-[var(--lg-radius-card)] space-y-0.5"
        [style.left.px]="x()"
        [style.top.px]="y()"
      >
        @for (item of items(); track item.id) {
          <button
            type="button"
            role="menuitem"
            ppGlassFocusRing
            [disabled]="!!item.disabled"
            class="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs text-left rounded-[var(--lg-radius-sm)]"
            [class.text-[var(--pp-danger)]]="!!item.danger"
            (click)="onPick(item)"
          >
            <span class="inline-flex items-center gap-2">
              @if (item.icon) { <app-glass-icon [name]="item.icon" [size]="14" /> }
              <span>{{ item.label }}</span>
            </span>
            @if (item.shortcut) { <kbd class="text-[10px] opacity-65">{{ item.shortcut }}</kbd> }
          </button>
        }
      </div>
    }
  `
})
export class GlassContextMenuComponent {
  readonly open = input<boolean>(false);
  readonly x = input<number>(0);
  readonly y = input<number>(0);
  readonly ariaLabel = input<string>('Bağlam menüsü');
  readonly items = input<readonly GlassMenuItem[]>([]);
  readonly selected = output<GlassMenuItem>();
  readonly closed = output<void>();

  onPick(item: GlassMenuItem): void {
    if (item.disabled) return;
    this.selected.emit(item);
    this.closed.emit();
  }
}
