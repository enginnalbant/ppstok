import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { resolveSemanticIcon, type SemanticIconId } from '../design-system/typography-icons.utils';

export type GlassButtonVariant =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'ghost'
  | 'outline'
  | 'destructive'
  | 'icon-only';

export type GlassButtonSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'app-glass-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      [type]="type()"
      [disabled]="isDisabled()"
      [attr.aria-label]="resolvedAriaLabel()"
      [attr.aria-busy]="loading() ? 'true' : null"
      [class]="buttonClasses()"
      (click)="onClick($event)"
    >
      @if (loading()) {
        <span class="material-icons text-sm animate-spin" aria-hidden="true">progress_activity</span>
      } @else if (iconGlyph()) {
        <span class="material-icons text-base" aria-hidden="true">{{ iconGlyph() }}</span>
      }
      @if (variant() !== 'icon-only') {
        <ng-content />
      }
    </button>
  `
})
export class GlassButtonComponent {
  readonly variant = input<GlassButtonVariant>('secondary');
  readonly size = input<GlassButtonSize>('md');
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly icon = input<SemanticIconId | null>(null);
  readonly ariaLabel = input<string>('');
  readonly disabled = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly pressed = output<MouseEvent>();

  readonly isDisabled = computed(() => this.disabled() || this.loading());
  readonly iconGlyph = computed(() => (this.icon() ? resolveSemanticIcon(this.icon()!).glyphName : ''));
  readonly resolvedAriaLabel = computed(() => {
    if (this.ariaLabel()) return this.ariaLabel();
    if (this.variant() === 'icon-only' && this.icon()) return resolveSemanticIcon(this.icon()!).ariaLabelTr;
    return null;
  });

  readonly buttonClasses = computed(() => {
    const base = 'inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2';
    const sizes: Record<GlassButtonSize, string> = { sm: 'min-h-7 px-2.5 text-xs', md: 'min-h-9 px-3 text-xs', lg: 'min-h-11 px-4 text-sm' };
    const variants: Record<GlassButtonVariant, string> = {
      primary: 'bg-blue-600 text-white hover:bg-blue-500 shadow-sm',
      secondary: 'pp-glass-liquid hover:brightness-110',
      tertiary: 'pp-glass-subtle hover:brightness-110',
      ghost: 'bg-transparent hover:bg-white/10',
      outline: 'pp-glass-subtle border',
      destructive: 'bg-red-600 text-white hover:bg-red-500',
      'icon-only': 'pp-glass-subtle min-w-9 min-h-9 p-1.5'
    };
    return `${base} ${sizes[this.size()]} ${variants[this.variant()]}`;
  });

  onClick(ev: MouseEvent): void {
    if (this.isDisabled()) {
      ev.preventDefault();
      return;
    }
    this.pressed.emit(ev);
  }
}
