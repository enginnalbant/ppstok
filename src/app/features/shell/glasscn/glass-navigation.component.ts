import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassFocusRingDirective } from './glass-focus-ring.directive';
import { GlassIconComponent } from './glass-icon.component';
import type { HybridIconName } from './hybrid-icon-registry.utils';

export interface GlassBreadcrumbItem {
  readonly id: string;
  readonly label: string;
}

export interface GlassNavItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: HybridIconName;
  readonly badge?: string;
}

@Component({
  selector: 'pp-glass-header',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      ppGlassSurface="glass-toolbar"
      surfaceRole="glass-header"
      surfaceLayer="Z5"
      role="banner"
      class="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--lg-radius-card)]"
    >
      <div class="flex items-center gap-3 min-w-0">
        <h1 class="text-sm font-semibold truncate text-[var(--lg-text-primary)]">{{ title() }}</h1>
        @if (subtitle()) {
          <span class="text-xs text-[var(--lg-text-muted)] truncate">{{ subtitle() }}</span>
        }
      </div>
      <div class="flex items-center gap-2"><ng-content /></div>
    </header>
  `
})
export class GlassHeaderComponent {
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
}

@Component({
  selector: 'pp-glass-breadcrumbs',
  standalone: true,
  imports: [GlassFocusRingDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav aria-label="İçerik yolu" class="flex items-center flex-wrap gap-1 text-xs">
      @for (item of items(); track item.id; let last = $last) {
        @if (!last) {
          <button
            type="button"
            ppGlassFocusRing
            class="px-1.5 py-0.5 rounded-[var(--lg-radius-sm)] text-[var(--lg-text-muted)] hover:text-[var(--lg-text-primary)]"
            (click)="navigate.emit(item)"
          >
            {{ item.label }}
          </button>
          <span aria-hidden="true" class="opacity-45">/</span>
        } @else {
          <span aria-current="page" class="px-1.5 py-0.5 font-semibold text-[var(--lg-text-primary)]">{{ item.label }}</span>
        }
      }
    </nav>
  `
})
export class GlassBreadcrumbsComponent {
  readonly items = input<readonly GlassBreadcrumbItem[]>([]);
  readonly navigate = output<GlassBreadcrumbItem>();
}

@Component({
  selector: 'pp-glass-nav-menu',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav
      ppGlassSurface="glass-subtle"
      surfaceRole="glass-nav-menu"
      [attr.aria-label]="ariaLabel()"
      class="flex flex-wrap items-center gap-1 p-1 rounded-[var(--lg-radius-card)]"
    >
      @for (item of items(); track item.id) {
        <button
          type="button"
          ppGlassFocusRing
          [attr.aria-current]="activeId() === item.id ? 'page' : null"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-[var(--lg-radius-control)] transition"
          [class.lg-profile-glass-control]="activeId() === item.id"
          [class.font-semibold]="activeId() === item.id"
          (click)="selected.emit(item.id)"
        >
          @if (item.icon) { <app-glass-icon [name]="item.icon" [size]="14" /> }
          <span>{{ item.label }}</span>
          @if (item.badge) {
            <span class="text-[10px] px-1.5 py-0.5 rounded-[var(--lg-radius-pill)] lg-tabular-nums opacity-80">{{ item.badge }}</span>
          }
        </button>
      }
    </nav>
  `
})
export class GlassNavigationMenuComponent {
  readonly ariaLabel = input<string>('Bileşen kategorileri');
  readonly items = input<readonly GlassNavItem[]>([]);
  readonly activeId = input<string>('');
  readonly selected = output<string>();
}
