import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GlassFocusRingDirective } from './glass-focus-ring.directive';

export interface GlassDataColumn<T extends Record<string, unknown> = Record<string, unknown>> {
  readonly key: keyof T & string;
  readonly label: string;
  readonly numeric?: boolean;
}

@Component({
  selector: 'pp-glass-data-grid',
  standalone: true,
  imports: [GlassFocusRingDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="region"
      [attr.aria-label]="ariaLabel()"
      class="lg-surface-opaque-critical rounded-[var(--lg-radius-card)] overflow-hidden"
    >
      <div class="overflow-auto max-h-[380px]">
        <table class="w-full text-left border-collapse text-xs">
          <thead class="sticky top-0 z-10 lg-surface-opaque-critical border-b border-current/15">
            <tr>
              @for (col of columns(); track col.key) {
                <th
                  scope="col"
                  class="px-3 py-2.5 font-semibold text-[var(--lg-text-secondary)]"
                  [class.text-right]="!!col.numeric"
                >
                  {{ col.label }}
                </th>
              }
            </tr>
          </thead>
          <tbody class="divide-y divide-current/10">
            @for (row of rows(); track row[rowKey()]; let i = $index) {
              <tr
                tabindex="0"
                ppGlassFocusRing
                [attr.aria-selected]="selectedId() === row[rowKey()]"
                class="cursor-pointer transition hover:bg-black/5"
                [class.bg-black/10]="selectedId() === row[rowKey()]"
                [class.font-semibold]="selectedId() === row[rowKey()]"
                (click)="rowSelected.emit(row)"
                (keydown)="onRowKeydown($event, i, row)"
              >
                @for (col of columns(); track col.key) {
                  <td
                    class="px-3 py-2.5 text-[var(--lg-text-primary)]"
                    [class.text-right]="!!col.numeric"
                    [class.lg-tabular-nums]="!!col.numeric"
                  >
                    {{ row[col.key] }}
                  </td>
                }
              </tr>
            } @empty {
              <tr>
                <td [attr.colspan]="columns().length || 1" class="px-4 py-8 text-center text-[var(--lg-text-muted)]">
                  {{ emptyText() }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `
})
export class GlassDataGridComponent<T extends Record<string, unknown> = Record<string, unknown>> {
  readonly ariaLabel = input<string>('Veri tablosu');
  readonly columns = input<readonly GlassDataColumn<T>[]>([]);
  readonly rows = input<readonly T[]>([]);
  readonly rowKey = input<string>('id');
  readonly selectedId = input<unknown>(null);
  readonly emptyText = input<string>('Görüntülenecek kayıt bulunamadı.');
  readonly rowSelected = output<T>();

  onRowKeydown(ev: KeyboardEvent, index: number, row: T): void {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      this.rowSelected.emit(row);
      return;
    }
    const list = this.rows();
    if (ev.key === 'ArrowDown' && index + 1 < list.length) {
      ev.preventDefault();
      this.rowSelected.emit(list[index + 1]);
    } else if (ev.key === 'ArrowUp' && index - 1 >= 0) {
      ev.preventDefault();
      this.rowSelected.emit(list[index - 1]);
    }
  }
}
