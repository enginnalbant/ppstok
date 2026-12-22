import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { WORKSPACE_APP_CATALOG } from '../logic/workspace-app-catalog.utils';

@Component({
  selector: 'app-workspace-app-launcher',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="pp-layer-global-overlay fixed inset-0 flex items-start justify-center pt-16 px-4" data-layer="Z5" (click)="closed.emit()">
        <div role="dialog" aria-modal="true" aria-label="Tüm Uygulama Menüleri"
             class="pp-glass-frosted w-full max-w-3xl rounded-2xl p-4 space-y-3 max-h-[75vh] overflow-y-auto"
             (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between gap-2 pb-2 border-b" style="border-color: var(--pp-border-subtle);">
            <div>
              <h2 class="text-sm font-semibold">Tüm PPSTOK Menüleri, Sayfalar ve Sihirbazlar</h2>
              <p class="text-[11px] opacity-70">23 modülün tamamı renksiz Liquid Glass pencerelerde açılır</p>
            </div>
            <input type="search" [value]="query()" (input)="onQuery($event)" placeholder="Menü veya sihirbaz ara..."
                   class="px-2.5 py-1.5 rounded-lg text-xs outline-none pp-glass-subtle w-48" />
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            @for (app of filteredApps(); track app.id) {
              <button type="button" (click)="selectApp(app.id)"
                      class="pp-glass-clear rounded-xl p-2.5 text-left flex items-start gap-2 cursor-pointer transition-transform hover:-translate-y-0.5">
                <span class="material-icons text-base shrink-0 mt-0.5" aria-hidden="true">{{ app.icon }}</span>
                <div class="min-w-0">
                  <div class="text-xs font-semibold truncate">{{ app.label }}</div>
                  <div class="text-[10px] opacity-70 truncate">{{ app.primaryTask }}</div>
                </div>
              </button>
            }
          </div>
        </div>
      </div>
    }
  `
})
export class WorkspaceAppLauncherComponent {
  readonly open = input<boolean>(false);
  readonly closed = output<void>();
  readonly appSelected = output<string>();
  readonly query = signal('');

  readonly filteredApps = computed(() => {
    const q = this.query().trim().toLocaleLowerCase('tr-TR');
    if (!q) return WORKSPACE_APP_CATALOG;
    return WORKSPACE_APP_CATALOG.filter(a =>
      a.label.toLocaleLowerCase('tr-TR').includes(q) ||
      a.primaryTask.toLocaleLowerCase('tr-TR').includes(q) ||
      a.aliases.some(al => al.toLocaleLowerCase('tr-TR').includes(q))
    );
  });

  onQuery(ev: Event): void {
    this.query.set((ev.target as HTMLInputElement).value);
  }

  selectApp(appId: string): void {
    this.appSelected.emit(appId);
    this.closed.emit();
  }
}
