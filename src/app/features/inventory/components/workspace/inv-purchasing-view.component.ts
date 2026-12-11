import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { PurchaseRequirementSuggestion } from '../../engines/purchasing-engine.utils';
import { extractHistoricalPurchasePrices } from '../../engines/supplier-engine.utils';
import { InventoryCatalogService } from '../../services/inventory-catalog.service';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryEngineService } from '../../services/inventory-engine.service';

@Component({
  selector: 'app-inv-purchasing-view',
  imports: [DecimalPipe],
  templateUrl: './inv-purchasing-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvPurchasingViewComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly catalog = inject(InventoryCatalogService);
  readonly engine = inject(InventoryEngineService);
  readonly host = input<any>();
  readonly visibleLimit = signal<number>(40);

  readonly pagedRequirements = computed(() =>
    this.dash.purchaseRequirements().slice(0, this.visibleLimit())
  );

  showMore(): void {
    this.visibleLimit.update(n => n + 40);
  }

  async openQuotationFromSuggestion(req: PurchaseRequirementSuggestion): Promise<void> {
    const history = extractHistoricalPurchasePrices(
      req.productCode,
      this.dash.store.siparisler(),
      this.dash.store.invDb.supplierParts()
    );
    const avg = history.length > 0 ? history.reduce((s, p) => s + p.unitPrice, 0) / history.length : 0;
    const now = new Date().toISOString();
    await this.catalog.createOrUpdateQuotation({
      id: `pq_${req.partId}_${Date.now()}`,
      partId: req.partId,
      productCode: req.productCode,
      productName: req.productName,
      requestedQty: req.recommendedOrderQty,
      createdAt: now,
      updatedAt: now,
      status: 'Taslak',
      historicalAvgPrice: Math.round(avg * 100) / 100,
      quotes: [],
      notes: req.explanation
    });
    this.host()?.setActiveTab?.('siparisler');
  }

  async receivePartial(productCode: string, qty: number, orderNo: string): Promise<void> {
    await this.engine.executeStockOperation({
      operationType: 'RECEIVE',
      partId: productCode,
      quantity: qty,
      documentRef: orderNo,
      reason: `Sipariş kısmi/tam mal kabul (${orderNo})`
    });
  }
}
