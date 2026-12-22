import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GlassSurfaceDirective } from '../liquid-glass/glass-surface.directive';
import { GlassButtonComponent } from './glass-button.component';

@Component({
  selector: 'pp-glass-window-controls',
  standalone: true,
  imports: [GlassButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="toolbar" aria-label="Pencere kontrolleri" class="inline-flex items-center gap-1">
      <pp-glass-button size="sm" variant="ghost" icon="minus" [iconOnly]="true" ariaLabel="Küçült" (pressed)="minimize.emit()" />
      <pp-glass-button size="sm" variant="ghost" icon="maximize" [iconOnly]="true" ariaLabel="Büyüt" (pressed)="maximize.emit()" />
      <pp-glass-button size="sm" variant="danger" icon="x" [iconOnly]="true" ariaLabel="Kapat" (pressed)="close.emit()" />
    </div>
  `
})
export class GlassWindowControlsComponent {
  readonly minimize = output<void>();
  readonly maximize = output<void>();
  readonly close = output<void>();
}

@Component({
  selector: 'pp-glass-titlebar',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassWindowControlsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      ppGlassSurface="glass-toolbar"
      surfaceRole="glass-titlebar"
      class="flex items-center justify-between gap-2 px-3 py-2 border-b border-current/10"
    >
      <span class="text-xs font-semibold truncate text-[var(--lg-text-primary)]">{{ title() }}</span>
      <pp-glass-window-controls (minimize)="minimize.emit()" (maximize)="maximize.emit()" (close)="close.emit()" />
    </header>
  `
})
export class GlassTitlebarComponent {
  readonly title = input<string>('Pencere');
  readonly minimize = output<void>();
  readonly maximize = output<void>();
  readonly close = output<void>();
}

@Component({
  selector: 'pp-glass-window-surface',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassTitlebarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      [ppGlassSurface]="focused() ? 'glass-prominent' : 'glass-standard'"
      surfaceRole="glass-window-surface"
      [surfaceLayer]="focused() ? 'Z3' : 'Z2'"
      [attr.aria-label]="title()"
      class="rounded-[var(--lg-radius-window)] overflow-hidden flex flex-col"
    >
      <pp-glass-titlebar [title]="title()" (close)="close.emit()" />
      <div class="p-3 flex-1"><ng-content /></div>
    </section>
  `
})
export class GlassWindowSurfaceComponent {
  readonly title = input<string>('Çalışma Penceresi');
  readonly focused = input<boolean>(false);
  readonly close = output<void>();
}

@Component({
  selector: 'pp-glass-split-divider',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      aria-label="Bölme ayırıcı"
      class="w-1.5 rounded-[var(--lg-radius-pill)] cursor-col-resize bg-current opacity-20 hover:opacity-45 transition"
    ></div>
  `
})
export class GlassSplitDividerComponent {}

@Component({
  selector: 'pp-glass-snap-indicator',
  standalone: true,
  imports: [GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (active()) {
      <div
        ppGlassSurface="glass-subtle"
        surfaceRole="glass-snap-indicator"
        aria-live="polite"
        class="rounded-[var(--lg-radius-window)] border-dashed border-2 p-3 text-xs font-semibold text-center text-[var(--lg-focus-ring-color)]"
      >
        {{ zoneLabel() }}
      </div>
    }
  `
})
export class GlassSnapIndicatorComponent {
  readonly active = input<boolean>(false);
  readonly zoneLabel = input<string>('Sol Yarım Bölge');
}

@Component({
  selector: 'pp-glass-workspace-switcher',
  standalone: true,
  imports: [GlassSurfaceDirective, GlassButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      ppGlassSurface="glass-toolbar"
      surfaceRole="glass-workspace-switcher"
      role="tablist"
      aria-label="Çalışma alanları"
      class="inline-flex items-center gap-1 p-1 rounded-[var(--lg-radius-control)]"
    >
      @for (ws of workspaces(); track ws.id) {
        <pp-glass-button
          size="sm"
          [variant]="activeId() === ws.id ? 'primary' : 'ghost'"
          [selected]="activeId() === ws.id"
          (pressed)="selected.emit(ws.id)"
        >
          {{ ws.label }}
        </pp-glass-button>
      }
    </div>
  `
})
export class GlassWorkspaceSwitcherComponent {
  readonly workspaces = input<readonly { id: string; label: string }[]>([]);
  readonly activeId = input<string>('');
  readonly selected = output<string>();
}
