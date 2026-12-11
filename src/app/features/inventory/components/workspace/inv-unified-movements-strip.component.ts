import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { StokHareketi } from '../../../../models';
import { getMovementTypeTone } from '../../engines/inventory-view-helpers.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { StockMovementsService } from '../../services/stock-movements.service';

@Component({
  selector: 'app-inv-unified-movements-strip',
  imports: [DecimalPipe, FormsModule, MatIconModule],
  templateUrl: './inv-unified-movements-strip.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvUnifiedMovementsStripComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly movements = inject(StockMovementsService);

  readonly localType = signal<string>('');
  readonly dateFrom = signal<string>('');
  readonly dateTo = signal<string>('');

  readonly recentMovements = computed(() => {
    const q = this.dash.unifiedSearchQuery().trim().toLowerCase();
    const t = this.localType();
    const from = this.dateFrom();
    const to = this.dateTo();
    return [...this.dash.store.stokHareketleri()]
      .filter(m => {
        if (t && m.type !== t) return false;
        if (from && m.date < from) return false;
        if (to && m.date > to) return false;
        if (!q) return true;
        return `${m.fisNo} ${m.productCode} ${m.productName} ${m.notes || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (b.transactionAt || b.date).localeCompare(a.transactionAt || a.date))
      .slice(0, 12);
  });

  tone(type: StokHareketi['type']) {
    return getMovementTypeTone(type);
  }

  inspectByCode(code: string, event: Event): void {
    event.stopPropagation();
    const found = this.dash.store.stokKartlari().find(s => s.productCode === code);
    if (found) this.dash.openInspect(found.id);
    else this.movements.viewStokHareketleriByCode(code, event);
  }
}
