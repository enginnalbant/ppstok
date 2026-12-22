import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import type { GlassMaterialProfile } from '../liquid-glass/liquid-glass-tokens.utils';
import type { ZLayerSlot } from '../liquid-glass/surface-layer.utils';

@Component({
  selector: 'app-glass-card',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      [ppGlassSurface]="profile()"
      [surfaceLayer]="layer()"
      [businessCritical]="businessCritical()"
      surfaceRole="card"
      class="rounded-[var(--lg-radius-card)] p-[var(--lg-density-pad)] space-y-2.5">
      @if (title()) {
        <header class="flex items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-semibold leading-snug">{{ title() }}</h3>
            @if (subtitle()) {
              <p class="text-xs opacity-70">{{ subtitle() }}</p>
            }
          </div>
          <ng-content select="[cardHeaderEnd]" />
        </header>
      }
      <div class="text-xs leading-relaxed">
        <ng-content />
      </div>
      <ng-content select="[cardFooter]" />
    </section>
  `
})
export class GlassCardComponent {
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly profile = input<GlassMaterialProfile>('glass-standard');
  readonly layer = input<ZLayerSlot>('Z2');
  readonly businessCritical = input<boolean>(false);
}
