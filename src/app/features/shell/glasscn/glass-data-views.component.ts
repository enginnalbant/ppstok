import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassButtonComponent } from './glass-button.component';
import { GlassIconComponent } from './glass-icon.component';
import type { HybridIconName } from './hybrid-icon-registry.utils';

@Component({
  selector: 'pp-glass-pagination',
  standalone: true,
  imports: [GlassButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav aria-label="Sayfalama" class="flex items-center justify-between gap-2 text-xs">
      <span class="text-[var(--lg-text-muted)] lg-tabular-nums">
        Sayfa {{ page() }} / {{ totalPages() }} ({{ totalItems() }} kayıt)
      </span>
      <div class="flex items-center gap-1.5">
        <pp-glass-button size="sm" [disabled]="page() <= 1" (pressed)="goTo(page() - 1)">Önceki</pp-glass-button>
        <pp-glass-button size="sm" [disabled]="page() >= totalPages()" (pressed)="goTo(page() + 1)">Sonraki</pp-glass-button>
      </div>
    </nav>
  `
})
export class GlassPaginationComponent {
  readonly page = model<number>(1);
  readonly pageSize = input<number>(10);
  readonly totalItems = input<number>(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalItems() / Math.max(1, this.pageSize()))));

  goTo(next: number): void {
    const clamped = Math.min(this.totalPages(), Math.max(1, next));
    this.page.set(clamped);
  }
}

@Component({
  selector: 'pp-glass-filters',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-subtle"
      surfaceRole="glass-filters"
      role="search"
      [attr.aria-label]="ariaLabel()"
      class="flex flex-wrap items-end gap-2.5 p-3 rounded-[var(--lg-radius-card)]"
    >
      <ng-content />
    </div>
  `
})
export class GlassFiltersBarComponent {
  readonly ariaLabel = input<string>('Filtre çubuğu');
}

@Component({
  selector: 'pp-glass-empty-state',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassIconComponent, GlassButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-subtle"
      surfaceRole="glass-empty-state"
      class="flex flex-col items-center justify-center text-center gap-2 p-6 rounded-[var(--lg-radius-card)]"
    >
      <app-glass-icon [name]="icon()" [size]="24" />
      <h3 class="text-sm font-semibold text-[var(--lg-text-primary)]">{{ title() }}</h3>
      @if (description()) {
        <p class="text-xs text-[var(--lg-text-muted)] max-w-sm">{{ description() }}</p>
      }
      @if (actionLabel()) {
        <pp-glass-button variant="primary" size="sm" (pressed)="action.emit()">{{ actionLabel() }}</pp-glass-button>
      }
    </div>
  `
})
export class GlassEmptyStateComponent {
  readonly title = input<string>('Kayıt bulunamadı');
  readonly description = input<string>('');
  readonly icon = input<HybridIconName>('package');
  readonly actionLabel = input<string>('');
  readonly action = output<void>();
}

@Component({
  selector: 'pp-glass-status',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span role="status" class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--lg-text-primary)]">
      <span [class]="dotClass()" aria-hidden="true"></span>
      <span>{{ label() }}</span>
    </span>
  `
})
export class GlassStatusIndicatorComponent {
  readonly label = input<string>('');
  readonly state = input<'ok' | 'warn' | 'error' | 'idle'>('ok');
  readonly dotClass = computed(() => {
    const color = this.state() === 'ok'
      ? 'bg-[var(--pp-success)]'
      : this.state() === 'warn'
        ? 'bg-[var(--pp-warning)]'
        : this.state() === 'error'
          ? 'bg-[var(--pp-danger)]'
          : 'bg-[var(--lg-text-muted)]';
    return `w-2 h-2 rounded-full inline-block ${color}`;
  });
}

@Component({
  selector: 'pp-glass-data-summary',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-standard"
      surfaceRole="glass-data-summary"
      class="rounded-[var(--lg-radius-card)] p-3 space-y-1"
    >
      <div class="text-[11px] font-medium text-[var(--lg-text-muted)]">{{ label() }}</div>
      <div class="text-lg font-semibold lg-tabular-nums text-[var(--lg-text-primary)]">{{ value() }}</div>
      @if (delta()) {
        <div class="text-[11px] font-medium lg-tabular-nums text-[var(--lg-text-secondary)]">{{ delta() }}</div>
      }
    </div>
  `
})
export class GlassDataSummaryComponent {
  readonly label = input<string>('');
  readonly value = input<string>('');
  readonly delta = input<string>('');
}
