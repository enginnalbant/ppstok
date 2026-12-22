import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';

export interface GlassTabItem {
  readonly id: string;
  readonly label: string;
}

@Component({
  selector: 'app-glass-tabs',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-subtle"
      surfaceLayer="Z2"
      surfaceRole="tablist"
      role="tablist"
      [attr.aria-label]="ariaLabel()"
      class="inline-flex flex-wrap items-center gap-1 rounded-[var(--lg-radius-card)] p-1">
      @for (tab of tabs(); track tab.id) {
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="activeId() === tab.id"
          (click)="activeIdChange.emit(tab.id)"
          class="px-3 py-1.5 rounded-[var(--lg-radius-control)] text-xs font-medium cursor-pointer transition-all"
          [class.bg-white/85]="activeId() === tab.id"
          [class.shadow-sm]="activeId() === tab.id"
          [class.opacity-70]="activeId() !== tab.id">
          {{ tab.label }}
        </button>
      }
    </div>
  `
})
export class GlassTabsComponent {
  readonly ariaLabel = input<string>('Sekmeler');
  readonly tabs = input<readonly GlassTabItem[]>([]);
  readonly activeId = input<string>('');
  readonly activeIdChange = output<string>();
}
