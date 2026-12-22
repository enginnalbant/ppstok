import { Directive, computed, input } from '@angular/core';

export type GlassInteractionState =
  | 'default'
  | 'hover'
  | 'focus-visible'
  | 'active'
  | 'selected'
  | 'disabled'
  | 'loading'
  | 'error'
  | 'success';

@Directive({
  selector: '[ppGlassStateLayer]',
  standalone: true,
  host: {
    'class': 'pp-glass-state-layer',
    '[attr.data-pp-state]': 'resolvedState()',
    '[attr.aria-disabled]': 'disabled() || loading() ? "true" : null',
    '[attr.aria-busy]': 'loading() ? "true" : null'
  }
})
export class GlassStateLayerDirective {
  readonly disabled = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly selected = input<boolean>(false);
  readonly error = input<boolean>(false);
  readonly success = input<boolean>(false);

  readonly resolvedState = computed<GlassInteractionState>(() => {
    if (this.disabled()) return 'disabled';
    if (this.loading()) return 'loading';
    if (this.error()) return 'error';
    if (this.success()) return 'success';
    if (this.selected()) return 'selected';
    return 'default';
  });
}
