import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { PurchaseQuotationComparison } from '../../../../models';
import { evaluateQuotationComparison } from '../../engines/purchasing-engine.utils';
import { extractHistoricalPurchasePrices } from '../../engines/supplier-engine.utils';
import { InventoryCatalogService } from '../../services/inventory-catalog.service';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';

@Component({
  selector: 'app-inv-quotations-view',
  imports: [DecimalPipe, FormsModule],
  templateUrl: './inv-quotations-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvQuotationsViewComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly catalog = inject(InventoryCatalogService);
  readonly evaluatedQuotations = computed(() =>
    this.dash.store.invDb.purchaseQuotations().map(comparison => ({
      comparison,
      evaluation: evaluateQuotationComparison(comparison)
    }))
  );

  readonly newPartId = signal<string>('');
  readonly newQty = signal<number>(50);
  readonly activeCompId = signal<string>('');
  readonly slotIndex = signal<1 | 2 | 3>(1);
  readonly supplierName = signal<string>('');
  readonly cariId = signal<string>('');
  readonly unitPrice = signal<number>(0);
  readonly currency = signal<'₺' | '$' | '€'>('₺');
  readonly leadTimeDays = signal<number>(7);

  async createComparison(): Promise<void> {
    const part = this.dash.store.stokKartlari().find(p => p.id === this.newPartId());
    if (!part || this.newQty() <= 0) return;
    const history = extractHistoricalPurchasePrices(
      part.productCode,
      this.dash.store.siparisler(),
      this.dash.store.invDb.supplierParts()
    );
    const avg = history.length > 0 ? history.reduce((s, p) => s + p.unitPrice, 0) / history.length : part.purchasePrice || 0;
    const now = new Date().toISOString();
    const id = `pq_${part.id}_${Date.now()}`;
    await this.catalog.createOrUpdateQuotation({
      id,
      partId: part.id,
      productCode: part.productCode,
      productName: part.productName,
      requestedQty: Number(this.newQty()),
      createdAt: now,
      updatedAt: now,
      status: 'Taslak',
      historicalAvgPrice: Math.round(avg * 100) / 100,
      quotes: []
    });
    this.activeCompId.set(id);
  }

  async addQuoteSlot(comp: PurchaseQuotationComparison): Promise<void> {
    const cari = this.dash.store.cariler().find(c => c.id === this.cariId());
    const name = cari?.name || this.supplierName().trim();
    if (!name || this.unitPrice() <= 0) return;
    const ok = await this.catalog.createOrUpdateQuotation(comp, {
      slotIndex: this.slotIndex(),
      cariId: cari?.id || `manual_${Date.now()}`,
      supplierName: name,
      unitPrice: Number(this.unitPrice()),
      currency: this.currency(),
      leadTimeDays: Math.max(0, Number(this.leadTimeDays() || 0))
    });
    if (ok) {
      this.supplierName.set('');
      this.unitPrice.set(0);
    }
  }

  setSlot(value: unknown): void {
    const n = Number(value);
    if (n === 1 || n === 2 || n === 3) this.slotIndex.set(n);
  }

  quoteForSlot(comp: PurchaseQuotationComparison, slot: number) {
    return comp.quotes.find(q => q.slotIndex === slot);
  }

  async approveSlot(comp: PurchaseQuotationComparison, slotIdx: 1 | 2 | 3): Promise<void> {
    await this.catalog.createOrUpdateQuotation({
      ...comp,
      selectedSlotIndex: slotIdx,
      status: 'Onaylandı',
      updatedAt: new Date().toISOString()
    });
  }
}
