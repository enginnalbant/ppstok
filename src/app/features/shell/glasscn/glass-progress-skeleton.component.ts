import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';

@Component({
  selector: 'app-glass-progress',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-1">
      @if (label()) {
        <div class="flex items-center justify-between text-[11px]">
          <span class="font-medium">{{ label() }}</span>
          <span class="font-mono lg-tabular-nums opacity-75">{{ clamped() }}%</span>
        </div>
      }
      <div
        ppGlassSurface="glass-subtle"
        surfaceLayer="Z2"
        surfaceRole="progressbar"
        role="progressbar"
        [attr.aria-valuenow]="clamped()"
        aria-valuemin="0"
        aria-valuemax="100"
        class="h-2 rounded-full overflow-hidden">
        <div class="h-full bg-blue-600 rounded-full transition-all duration-200" [style.width.%]="clamped()"></div>
      </div>
    </div>
  `
})
export class GlassProgressComponent {
  readonly label = input<string>('');
  readonly value = input<number>(0);
  readonly clamped = computed(() => Math.min(Math.max(Math.round(this.value()), 0), 100));
}

@Component({
  selector: 'app-glass-skeleton',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-subtle"
      surfaceLayer="Z2"
      surfaceRole="skeleton"
      aria-hidden="true"
      class="rounded-[var(--lg-radius-control)] animate-pulse motion-reduce:animate-none"
      [style.height.px]="heightPx()"
      [style.width]="width()">
    </div>
  `
})
export class GlassSkeletonComponent {
  readonly heightPx = input<number>(14);
  readonly width = input<string>('100%');
}
