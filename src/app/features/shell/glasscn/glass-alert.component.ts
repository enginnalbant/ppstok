import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassIconComponent } from './glass-icon.component';

export type GlassAlertTone = 'info' | 'success' | 'warning' | 'error';

@Component({
  selector: 'app-glass-alert',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-standard"
      surfaceLayer="Z2"
      surfaceRole="alert"
      [attr.role]="tone() === 'error' ? 'alert' : 'status'"
      class="rounded-[var(--lg-radius-card)] px-3.5 py-2.5 flex items-start gap-2.5 text-xs border-l-4"
      [class]="accentBorderClass()">
      <app-glass-icon [name]="iconName()" [size]="16" class="mt-0.5 shrink-0" />
      <div class="space-y-0.5 min-w-0">
        @if (title()) {
          <p class="font-semibold">{{ title() }}</p>
        }
        <p class="opacity-80"><ng-content /></p>
      </div>
    </div>
  `
})
export class GlassAlertComponent {
  readonly tone = input<GlassAlertTone>('info');
  readonly title = input<string>('');

  readonly iconName = computed(() => {
    const t = this.tone();
    if (t === 'success') return 'check-circle';
    if (t === 'warning') return 'alert-triangle';
    if (t === 'error') return 'alert-circle';
    return 'info';
  });

  readonly accentBorderClass = computed(() => {
    const t = this.tone();
    if (t === 'success') return 'border-l-emerald-600';
    if (t === 'warning') return 'border-l-amber-500';
    if (t === 'error') return 'border-l-rose-600';
    return 'border-l-blue-600';
  });
}
