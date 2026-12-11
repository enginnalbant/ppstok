import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { EnrichedStock } from '../../../../core/domain/stock-enrichment.utils';
import type { StokKarti } from '../../../../models';
import { InventoryCatalogService } from '../../services/inventory-catalog.service';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryService } from '../../services/inventory.service';
import { StockMovementsService } from '../../services/stock-movements.service';

@Component({
  selector: 'app-inv-product-cards',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './inv-product-cards.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvProductCardsComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  readonly catalog = inject(InventoryCatalogService);
  readonly movements = inject(StockMovementsService);
  readonly host = input<any>();
  readonly visibleLimit = signal<number>(48);
  readonly pagedStoklar = computed(() => this.inv.filteredStoklar().slice(0, this.visibleLimit()));

  showMore(): void {
    this.visibleLimit.update(n => n + 48);
  }

  fillPct(st: EnrichedStock): number {
    const ref = Math.max(st.safetyStock * 2, 1);
    return Math.min(100, Math.round((st.currentStock / ref) * 100));
  }

  archivePart(part: StokKarti, event: Event): void {
    event.stopPropagation();
    void this.catalog.archiveOrDeletePart(part, 'archive');
  }

  safeDeletePart(part: StokKarti, event: Event): void {
    event.stopPropagation();
    void this.catalog.archiveOrDeletePart(part, 'delete');
  }
}
