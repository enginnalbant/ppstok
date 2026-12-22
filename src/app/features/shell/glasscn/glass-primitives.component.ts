import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { GlassMaterialProfile } from '../liquid-glass/liquid-glass-tokens.utils';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';

export type GlassBadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

@Component({
  selector: 'pp-glass-panel',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      [ppGlassSurface]="profile()"
      [surfaceRole]="roleName()"
      [attr.aria-label]="heading() || null"
      class="rounded-[var(--lg-radius-card)] p-[var(--lg-density-pad)] space-y-3"
    >
      @if (heading()) {
        <header class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-[var(--lg-text-primary)]">{{ heading() }}</h3>
          <ng-content select="[panel-actions]" />
        </header>
      }
      <ng-content />
    </section>
  `
})
export class GlassPanelComponent {
  readonly heading = input<string>('');
  readonly profile = input<GlassMaterialProfile>('glass-standard');
  readonly roleName = input<string>('glass-panel');
}

@Component({
  selector: 'pp-glass-section',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      ppGlassSurface="glass-subtle"
      surfaceRole="glass-section"
      [attr.aria-label]="title() || null"
      class="rounded-[var(--lg-radius-card)] p-[var(--lg-density-pad)] space-y-2.5"
    >
      @if (title()) {
        <div>
          <h2 class="text-sm font-semibold text-[var(--lg-text-primary)]">{{ title() }}</h2>
          @if (description()) {
            <p class="text-xs text-[var(--lg-text-muted)] mt-0.5">{{ description() }}</p>
          }
        </div>
      }
      <ng-content />
    </section>
  `
})
export class GlassSectionComponent {
  readonly title = input<string>('');
  readonly description = input<string>('');
}

@Component({
  selector: 'pp-glass-badge',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      ppGlassSurface="glass-subtle"
      surfaceRole="glass-badge"
      role="status"
      [class]="badgeClass()"
    >
      <ng-content />
    </span>
  `
})
export class GlassBadgeComponent {
  readonly tone = input<GlassBadgeTone>('neutral');
  readonly badgeClass = computed(() => {
    const toneCls = this.tone() === 'success'
      ? 'text-[var(--pp-success)]'
      : this.tone() === 'warning'
        ? 'text-[var(--pp-warning)]'
        : this.tone() === 'danger'
          ? 'text-[var(--pp-danger)]'
          : this.tone() === 'info'
            ? 'text-[var(--lg-focus-ring-color)]'
            : 'text-[var(--lg-text-secondary)]';
    return `inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-[var(--lg-radius-pill)] lg-tabular-nums ${toneCls}`;
  });
}

@Component({
  selector: 'pp-glass-divider',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="separator"
      [attr.aria-orientation]="orientation()"
      [class]="orientation() === 'vertical' ? 'w-px self-stretch bg-current opacity-15' : 'h-px w-full bg-current opacity-15'"
    ></div>
  `
})
export class GlassDividerComponent {
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
}
