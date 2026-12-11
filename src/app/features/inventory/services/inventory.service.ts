import { Injectable, computed, inject, signal } from '@angular/core';
import { computeStockConsumptionTrend, computeStockReportSummary } from '../../../core/domain/stock-analytics.utils';
import type { EnrichedStock } from '../../../core/domain/stock-enrichment.utils';
import { generateStockReportPdf } from '../../../core/pdf/stock-pdf.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { StokKarti } from '../../../models';
import {
  applyBulkTagsToList,
  buildStokFromForm,
  createBulkTaggingForm,
  createStokForm,
  toStokFormValue
} from '../logic/inventory-form.utils';
import {
  computeActiveFulfillmentRatio,
  computeRecommendedReorderQty,
  computeStockIndicators,
  extractStockCategories,
  type StockIndicators,
  type StockIndicatorTarget
} from '../logic/stock-indicators.utils';

@Injectable({ providedIn: 'root' })
export class InventoryService {
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);

  readonly stockSearchQuery = signal<string>('');
  readonly selectedStockIds = signal<string[]>([]);
  readonly isStokModalOpen = signal<boolean>(false);
  readonly editingStok = signal<StokKarti | null>(null);
  readonly isBulkTaggingModalOpen = signal<boolean>(false);
  readonly stockReportRangeDays = signal<30 | 90 | 0>(30);
  readonly stockAnalysisCategory = signal<string>('ALL');

  readonly stokForm = createStokForm();
  readonly bulkTaggingForm = createBulkTaggingForm();

  readonly filteredStoklar = computed<EnrichedStock[]>(() => {
    const list = this.store.stoklar();
    const query = this.stockSearchQuery().toLowerCase().trim();
    if (!query) return list;
    return list.filter(
      item =>
        item.productName.toLowerCase().includes(query) ||
        item.productCode.toLowerCase().includes(query)
    );
  });

  readonly stockReportStats = computed(() =>
    computeStockReportSummary(
      this.store.stokKartlari(),
      this.store.stokHareketleri(),
      this.stockReportRangeDays()
    )
  );

  readonly stockCategories = computed(() => extractStockCategories(this.store.stokKartlari()));

  readonly stockAnalysisTrend = computed(() =>
    computeStockConsumptionTrend(
      this.store.stokKartlari(),
      this.store.stokHareketleri(),
      this.stockAnalysisCategory()
    )
  );

  readonly fulfillmentRatio = computed(() => computeActiveFulfillmentRatio(this.store.siparisler()));
  readonly criticalStocksCount = computed(() => this.store.kritikStoklarList().length);

  getStockBalance(productCode: string): number {
    return this.store.getStockBalance(productCode);
  }

  getRecommendedReorderQty(currentStock: number, safetyStock: number): number {
    return computeRecommendedReorderQty(currentStock, safetyStock);
  }

  getStockIndicators(stock: StockIndicatorTarget | null | undefined): StockIndicators | null {
    return computeStockIndicators(
      stock,
      this.store.requisitions(),
      this.store.plannedOrders(),
      this.store.siparisler(),
      this.store.stokHareketleri()
    );
  }

  openNewStokModal(): void {
    this.editingStok.set(null);
    this.stokForm.reset({
      id: '',
      productCode: 'ST-' + Math.floor(100 + Math.random() * 900),
      productName: '',
      unit: 'Adet',
      safetyStock: 10,
      initialQty: 0,
      notes: '',
      category: '',
      tags: ''
    });
    this.isStokModalOpen.set(true);
  }

  openEditStokModal(st: StokKarti, event?: Event): void {
    event?.stopPropagation();
    this.editingStok.set(st);
    this.stokForm.setValue(toStokFormValue(st));
    this.isStokModalOpen.set(true);
  }

  async saveStok(): Promise<void> {
    if (this.stokForm.invalid) {
      this.stokForm.markAllAsTouched();
      return;
    }
    const stok = buildStokFromForm(this.stokForm.getRawValue(), this.editingStok());
    await this.store.db.saveStok(stok);
    this.isStokModalOpen.set(false);
  }

  deleteStok(id: string, event?: Event): void {
    event?.stopPropagation();
    this.ui.showConfirm(
      'Stok Kartını Sil',
      'Bu stok kartını silmek istediğinize emin misiniz?',
      async () => {
        await this.store.db.deleteStok(id);
      }
    );
  }

  toggleStockSelection(id: string): void {
    this.selectedStockIds.update(ids => (ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]));
  }

  toggleAllStocks(event: Event): void {
    const isChecked = (event.target as HTMLInputElement).checked;
    this.selectedStockIds.set(isChecked ? this.filteredStoklar().map(s => s.id) : []);
  }

  applyBulkTags(): void {
    const { category, tags } = this.bulkTaggingForm.value;
    const ids = this.selectedStockIds();
    this.store.stokKartlari.update(stocks => applyBulkTagsToList(stocks, ids, category, tags));
    ids.forEach(id => {
      const stok = this.store.stokKartlari().find(s => s.id === id);
      if (stok) void this.store.db.saveStok(stok);
    });
    this.isBulkTaggingModalOpen.set(false);
    this.bulkTaggingForm.reset();
    this.selectedStockIds.set([]);
  }

  cycleStockReportRange(): void {
    const current = this.stockReportRangeDays();
    this.stockReportRangeDays.set(current === 30 ? 90 : current === 90 ? 0 : 30);
  }

  async exportStockReportPdf(): Promise<void> {
    await generateStockReportPdf({
      summary: this.stockReportStats(),
      rangeDays: this.stockReportRangeDays(),
      todayIsoDate: this.ui.todayIsoDate,
      activeCount: this.store.stokKartlari().length,
      criticalCount: this.store.kritikStoklarList().length,
      stocks: this.store.stoklar()
    });
  }
}
