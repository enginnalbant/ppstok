import { Injectable, computed, inject, signal } from '@angular/core';
import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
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

import {
  buildBulkStockDeleteConfirmMessage,
  pruneDeletedStockSelection,
  resolveBulkStockDeleteTargets,
  resolveRelatedStockItemIds,
  resolveZeroStockIds,
  toggleFilteredStockSelection,
  toggleStockSelectionId
} from '../logic/stock-selection.utils';

@Injectable({ providedIn: 'root' })
export class InventoryService {
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);

  readonly stockSearchQuery = signal<string>('');
  readonly selectedStockIds = signal<string[]>([]);
  readonly isBulkDeleting = signal<boolean>(false);
  readonly isStokModalOpen = signal<boolean>(false);
  readonly editingStok = signal<StokKarti | null>(null);
  readonly isBulkTaggingModalOpen = signal<boolean>(false);
  readonly stockReportRangeDays = signal<30 | 90 | 0>(30);
  readonly stockAnalysisCategory = signal<string>('ALL');

  readonly stokForm = createStokForm();
  readonly bulkTaggingForm = createBulkTaggingForm();

  readonly selectedExistingStockIds = computed(() =>
    resolveBulkStockDeleteTargets(this.selectedStockIds(), this.store.stokKartlari())
  );
  readonly zeroStockIds = computed(() => resolveZeroStockIds(this.store.stokKartlari()));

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
    this.ui.showConfirm('Stok Kartını Sil', 'Bu stok kartını silmek istediğinize emin misiniz?', async () => {
      await this.store.db.deleteStok(id);
      this.selectedStockIds.update(ids => pruneDeletedStockSelection(ids, [id]));
    });
  }

  toggleStockSelection(id: string): void {
    this.selectedStockIds.update(ids => toggleStockSelectionId(ids, id));
  }

  toggleVisibleStocks(visibleIds: string[]): void {
    this.selectedStockIds.update(ids => toggleFilteredStockSelection(ids, visibleIds));
  }

  toggleAllStocks(event: Event): void {
    const isChecked = (event.target as HTMLInputElement).checked;
    this.selectedStockIds.set(isChecked ? this.filteredStoklar().map(s => s.id) : []);
  }

  deleteSelectedStocks(): void {
    this.confirmBulkDelete(this.selectedExistingStockIds(), 'Seçili Stokları Toplu Sil', 'Seçilen');
  }

  deleteZeroStocks(): void {
    this.confirmBulkDelete(this.zeroStockIds(), 'Stoğu 0 Olanları Toplu Sil', 'Stoğu 0 olan');
  }

  deleteAllStocks(): void {
    this.confirmBulkDelete(this.store.stokKartlari().map(s => s.id), 'Tüm Stok Kartlarını Sil', 'Tüm');
  }

  private confirmBulkDelete(ids: string[], title: string, scopeLabel: string): void {
    const targets = resolveBulkStockDeleteTargets(ids, this.store.stokKartlari());
    if (targets.length === 0 || this.isBulkDeleting()) return;
    this.ui.showConfirm(title, buildBulkStockDeleteConfirmMessage(targets.length, scopeLabel), async () => {
      this.isBulkDeleting.set(true);
      try {
        const relatedItems = resolveRelatedStockItemIds(targets, this.store.invDb.stockItems());
        const ops: AtomicWriteOperation[] = [
          ...targets.map(id => ({ colName: 'stoklar' as const, id, data: {}, mode: 'delete' as const })),
          ...relatedItems.map(id => ({ colName: 'stockItems' as const, id, data: {}, mode: 'delete' as const }))
        ];
        await this.store.db.commitAtomic(ops);
        this.selectedStockIds.update(prev => pruneDeletedStockSelection(prev, targets));
      } finally { this.isBulkDeleting.set(false); }
    });
  }

  async applyBulkTags(): Promise<void> {
    const { category, tags } = this.bulkTaggingForm.value;
    const ids = this.selectedStockIds();
    const idSet = new Set(ids);
    const updatedAll = applyBulkTagsToList(this.store.allFirestoreStokKartlari(), ids, category, tags);
    this.store.allFirestoreStokKartlari.set(updatedAll);
    const changed = updatedAll.filter(s => idSet.has(s.id));
    if (changed.length > 0) await this.store.db.saveStoklar(changed);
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
