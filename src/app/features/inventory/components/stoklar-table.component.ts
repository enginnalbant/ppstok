import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { StokKarti } from '../../../models';
import { getStockHealthMeta } from '../engines/inventory-view-helpers.utils';
import { InventoryDashboardService } from '../services/inventory-dashboard.service';
import { InventoryService } from '../services/inventory.service';
import { StockMovementsService } from '../services/stock-movements.service';

export interface ProductTableColumns {
  barcode: boolean;
  category: boolean;
  flow: boolean;
  safety: boolean;
  value: boolean;
}

@Component({
  selector: 'app-stoklar-table',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './stoklar-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StoklarTableComponent {
  readonly inv = inject(InventoryService);
  readonly movements = inject(StockMovementsService);
  readonly dash = inject(InventoryDashboardService);
  readonly host = input<any>();
  readonly cols = input<ProductTableColumns>({ barcode: true, category: true, flow: true, safety: true, value: false });
  readonly visibleLimit = signal<number>(48);
  readonly pagedStoklar = computed(() => this.dash.filteredProducts().slice(0, this.visibleLimit()));
  readonly allFilteredSelected = computed(() => {
    const visible = this.dash.filteredProducts();
    const selected = this.inv.selectedStockIds();
    return visible.length > 0 && visible.every(st => selected.includes(st.id));
  });

  showMore(): void {
    this.visibleLimit.update(n => n + 48);
  }

  toggleAllFiltered(): void {
    this.inv.toggleVisibleStocks(this.dash.filteredProducts().map(s => s.id));
  }

  summaryFor(part: StokKarti) {
    return this.dash.partSummaryMap().get(part.id);
  }

  flowFor(code: string) {
    return this.dash.productMovementStatsMap().get(code) || { incomingQty: 0, outgoingQty: 0, movementCount: 0, lastMovementDate: '' };
  }

  healthMeta(part: StokKarti) {
    const h = this.summaryFor(part)?.health || ((part.initialQty || 0) <= (part.safetyStock || 0) ? 'critical' : 'healthy');
    return getStockHealthMeta(h);
  }

  startMovement(part: StokKarti, event: Event): void {
    event.stopPropagation();
    this.movements.openStokHareketiModal('Giriş', part);
  }
}
