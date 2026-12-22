import { Directive, input } from '@angular/core';

@Directive({
  selector: '[ppGlassFocusRing]',
  standalone: true,
  host: {
    '[class.pp-glass-focus-ring]': 'focusRingEnabled()',
    '[attr.data-pp-focus-ring]': 'focusRingEnabled() ? "on" : "off"'
  }
})
export class GlassFocusRingDirective {
  readonly focusRingEnabled = input<boolean>(true);
}
