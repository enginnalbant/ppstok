import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { GlassMaterialProfile } from '../liquid-glass/liquid-glass-tokens.utils';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassFocusRingDirective } from './glass-focus-ring.directive';
import { GlassIconComponent } from './glass-icon.component';
import { GlassStateLayerDirective } from './glass-state-layer.directive';
import type { HybridIconName } from './hybrid-icon-registry.utils';

export type GlassButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type GlassButtonSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'pp-glass-button',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassFocusRingDirective, GlassStateLayerDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      [type]="type()"
      [ppGlassSurface]="surfaceProfile()"
      [surfaceRole]="surfaceRole()"
      ppGlassFocusRing
      ppGlassStateLayer
      [disabled]="disabled() || loading()"
      [loading]="loading()"
      [selected]="selected()"
      [error]="error()"
      [success]="success()"
      [attr.aria-label]="ariaLabel() || null"
      [attr.aria-pressed]="toggleable() ? selected() : null"
      [class]="buttonClass()"
      (click)="onClick($event)"
    >
      @if (loading()) {
        <span class="inline-block w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" aria-hidden="true"></span>
      } @else if (icon()) {
        <app-glass-icon [name]="icon()!" [size]="iconSize()" />
      }
      @if (!iconOnly()) {
        <span class="truncate"><ng-content /></span>
      }
    </button>
  `
})
export class GlassButtonComponent {
  readonly variant = input<GlassButtonVariant>('secondary');
  readonly size = input<GlassButtonSize>('md');
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly icon = input<HybridIconName | null>(null);
  readonly iconOnly = input<boolean>(false);
  readonly ariaLabel = input<string>('');
  readonly disabled = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly selected = input<boolean>(false);
  readonly toggleable = input<boolean>(false);
  readonly error = input<boolean>(false);
  readonly success = input<boolean>(false);
  readonly surfaceRole = input<string>('glass-button');
  readonly pressed = output<MouseEvent>();

  readonly surfaceProfile = computed<GlassMaterialProfile>(() =>
    this.variant() === 'primary' ? 'glass-interactive' : 'glass-control'
  );

  readonly iconSize = computed<14 | 16 | 20>(() => (this.size() === 'sm' ? 14 : this.size() === 'lg' ? 20 : 16));

  readonly buttonClass = computed(() => {
    const sizeCls = this.iconOnly()
      ? (this.size() === 'sm' ? 'w-8 h-8 p-0' : this.size() === 'lg' ? 'w-11 h-11 p-0' : 'w-10 h-10 p-0')
      : (this.size() === 'sm' ? 'px-2.5 py-1.5 text-xs min-h-[32px]' : this.size() === 'lg' ? 'px-4 py-2.5 text-sm min-h-[44px]' : 'px-3.5 py-2 text-xs min-h-[40px]');
    const varCls = this.variant() === 'primary'
      ? 'font-semibold text-[var(--lg-focus-ring-color)]'
      : this.variant() === 'danger'
        ? 'font-semibold text-[var(--pp-danger)]'
        : this.variant() === 'ghost'
          ? 'font-medium border-transparent shadow-none'
          : 'font-medium text-[var(--lg-text-primary)]';
    return `inline-flex items-center justify-center gap-1.5 rounded-[var(--lg-radius-control)] transition ${sizeCls} ${varCls}`;
  });

  onClick(ev: MouseEvent): void {
    if (this.disabled() || this.loading()) return;
    this.pressed.emit(ev);
  }
}

@Component({
  selector: 'pp-glass-button-group',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="group" [attr.aria-label]="ariaLabel()" class="inline-flex flex-wrap items-center gap-1.5">
      <ng-content />
    </div>
  `
})
export class GlassButtonGroupComponent {
  readonly ariaLabel = input<string>('Eylem grubu');
}
