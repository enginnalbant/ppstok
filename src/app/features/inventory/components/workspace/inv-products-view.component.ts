import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../../core/state/app-ui.service';
import { BulkCountService } from '../../services/bulk-count.service';
import { InventoryCatalogService } from '../../services/inventory-catalog.service';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryEngineService } from '../../services/inventory-engine.service';
import { InventoryService } from '../../services/inventory.service';
import { StockMovementsService } from '../../services/stock-movements.service';
import { StockWizardService } from '../../services/stock-wizard.service';
import { StoklarTableComponent, type ProductTableColumns } from '../stoklar-table.component';
import { InvProductCardsComponent } from './inv-product-cards.component';
import { InvProductsTopComponent } from './inv-products-top.component';
import { InvUnifiedMovementsStripComponent } from './inv-unified-movements-strip.component';

@Component({
  selector: 'app-inv-products-view',
  imports: [
    FormsModule, MatIconModule, InvProductsTopComponent,
    StoklarTableComponent, InvProductCardsComponent, InvUnifiedMovementsStripComponent
  ],
  templateUrl: './inv-products-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvProductsViewComponent {
  readonly ui = inject(AppUiService);
  readonly inv = inject(InventoryService);
  readonly wizard = inject(StockWizardService);
  readonly bulkCount = inject(BulkCountService);
  readonly engine = inject(InventoryEngineService);
  readonly catalog = inject(InventoryCatalogService);
  readonly dash = inject(InventoryDashboardService);
  readonly movements = inject(StockMovementsService);
  readonly host = input<any>();

  openBarcodeScanner(): void {
    this.ui.activeTab.set('aisrp_scanner');
  }

  readonly newCatName = signal<string>('');
  readonly newCatParentId = signal<string>('');
  readonly showColumnsMenu = signal<boolean>(false);
  readonly showMovementsStrip = signal<boolean>(true);
  readonly visibleCols = signal<ProductTableColumns>({
    barcode: true,
    category: true,
    flow: true,
    safety: true,
    value: false
  });

  readonly movementSummary = computed(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const st of this.dash.productMovementStatsMap().values()) {
      totalIn += st.incomingQty;
      totalOut += st.outgoingQty;
    }
    return { totalIn, totalOut, totalMovements: this.dash.store.stokHareketleri().length };
  });

  toggleCol(key: keyof ProductTableColumns): void {
    this.visibleCols.update(c => ({ ...c, [key]: !c[key] }));
  }

  toggleSortDir(): void {
    this.dash.productSortDir.update(d => (d === 'asc' ? 'desc' : 'asc'));
  }

  async addCategory(): Promise<void> {
    if (!this.newCatName().trim()) return;
    await this.catalog.saveCategory(this.newCatName(), this.newCatParentId() || null);
    this.newCatName.set('');
    this.newCatParentId.set('');
  }
}
