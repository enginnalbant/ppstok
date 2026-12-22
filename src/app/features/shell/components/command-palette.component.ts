import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { searchGlobalCommands, type ShellCommandDefinition } from '../logic/command-registry.utils';

@Component({
  selector: 'app-command-palette',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()'
  },
  template: `
    @if (open()) {
      <!-- Z5 structural layer (NO liquid glass on layer; Liquid Glass on mounted dialog card) -->
      <div class="pp-layer-global-overlay fixed inset-0 flex items-start justify-center pt-20 px-4"
           data-layer="Z5" style="background: rgba(15, 23, 42, 0.36);" (click)="closed.emit()">
        <div role="dialog" aria-modal="true" aria-label="Komut Paleti"
             class="pp-glass-frosted w-full max-w-lg rounded-2xl overflow-hidden"
             (click)="$event.stopPropagation()">
          <div class="flex items-center gap-2 px-4 py-3 border-b" style="border-color: var(--pp-border-subtle);">
            <span class="material-icons text-base" aria-hidden="true">search</span>
            <input type="text"
                   class="flex-1 bg-transparent text-sm outline-none"
                   placeholder="Uygulama, aksiyon veya çalışma alanı komutu ara..."
                   [value]="query()"
                   (input)="onQueryInput($event)"
                   (keydown.arrowdown)="moveSelection(1, $event)"
                   (keydown.arrowup)="moveSelection(-1, $event)"
                   (keydown.enter)="executeSelected($event)" />
            <kbd class="px-1.5 py-0.5 rounded text-[10px] pp-glass-subtle">ESC</kbd>
          </div>
          <div role="listbox" class="max-h-72 overflow-y-auto p-2 space-y-1">
            @for (cmd of results(); track cmd.id; let idx = $index) {
              <button type="button" role="option" [attr.aria-selected]="idx === selectedIndex()"
                      (click)="selectCommand(cmd)"
                      class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs text-left cursor-pointer transition-colors"
                      [style.background]="idx === selectedIndex() ? 'var(--pp-accent-soft)' : 'transparent'">
                <span class="flex items-center gap-2 min-w-0">
                  <span class="material-icons text-base shrink-0" aria-hidden="true">{{ cmd.icon }}</span>
                  <span class="truncate font-medium">{{ cmd.label }}</span>
                </span>
                @if (cmd.shortcut) {
                  <kbd class="px-1.5 py-0.5 rounded text-[10px] pp-glass-subtle shrink-0">{{ cmd.shortcut }}</kbd>
                }
              </button>
            } @empty {
              <div class="px-3 py-6 text-center text-xs" style="color: var(--pp-text-muted);">
                Eşleşen komut bulunamadı.
              </div>
            }
          </div>
        </div>
      </div>
    }
  `
})
export class CommandPaletteComponent {
  readonly open = input<boolean>(false);
  readonly closed = output<void>();
  readonly commandSelected = output<ShellCommandDefinition>();

  readonly query = signal<string>('');
  readonly selectedIndex = signal<number>(0);
  readonly results = computed(() => searchGlobalCommands(this.query()));

  onQueryInput(ev: Event): void {
    this.query.set((ev.target as HTMLInputElement).value);
    this.selectedIndex.set(0);
  }

  moveSelection(delta: number, ev: Event): void {
    ev.preventDefault();
    const len = this.results().length;
    if (len === 0) return;
    this.selectedIndex.set((this.selectedIndex() + delta + len) % len);
  }

  executeSelected(ev: Event): void {
    ev.preventDefault();
    const cmd = this.results()[this.selectedIndex()];
    if (cmd) this.selectCommand(cmd);
  }

  selectCommand(cmd: ShellCommandDefinition): void {
    this.commandSelected.emit(cmd);
    this.query.set('');
    this.selectedIndex.set(0);
  }

  onEscape(): void {
    if (this.open()) this.closed.emit();
  }
}
