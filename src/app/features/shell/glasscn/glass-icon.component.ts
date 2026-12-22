import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { resolveHybridIcon, type GlassIconSize } from './hybrid-icon-registry.utils';

@Component({
  selector: 'app-glass-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      [attr.aria-hidden]="ariaLabel() ? null : 'true'"
      [attr.aria-label]="ariaLabel() || null"
      class="inline-block shrink-0 align-middle">
      @for (d of icon().paths; track d) {
        <path [attr.d]="d" />
      }
    </svg>
  `
})
export class GlassIconComponent {
  readonly name = input.required<string>();
  readonly size = input<GlassIconSize>(16);
  readonly ariaLabel = input<string | null>(null);
  readonly icon = computed(() => resolveHybridIcon(this.name()));
}
