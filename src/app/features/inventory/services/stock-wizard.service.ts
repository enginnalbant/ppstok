import { Injectable, computed, inject, signal } from '@angular/core';
import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import type { StockWizardParsedItem } from '../../../core/import-export/stock-wizard-analyzer.utils';
import { isSpreadsheetFileName, parseXlsxBufferToText } from '../../../core/import-export/stock-wizard-xlsx.utils';
import { generateStockWizardPdf } from '../../../core/pdf/stock-wizard-pdf.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { StokHareketi, StokKarti } from '../../../models';
import { groupMissingWizardItems, type MissingGroupMode } from '../engines/stock-wizard-grouping.utils';
import { analyzeByCriteria, analyzeWizardInputDiagnostics, downloadSampleWizardCsvFile, downloadSampleWizardXlsxFile, filterParsedWizardItems, type WizardMatchCriteria, type WizardSourceFormat } from '../engines/stock-wizard-view.utils';
import { buildQuickWizardMovement, buildStockWizardSavePlan, decodeWizardTextBuffer, downloadWizardCsvReport } from '../logic/stock-wizard-ops.utils';

@Injectable({ providedIn: 'root' })
export class StockWizardService {
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);

  readonly isStockWizardOpen = signal<boolean>(false);
  readonly stockWizardStep = signal<number>(1);
  readonly stockWizardType = signal<'Giriş' | 'Çıkış'>('Giriş');
  readonly stockWizardSelectedProduct = signal<StokKarti | null>(null);
  readonly stockWizardQty = signal<number>(0);
  readonly stockWizardNotes = signal<string>('');
  readonly stockWizardLocation = signal<string>('Merkez Depo');
  readonly stockWizardPersonel = signal<string>('Depo Sorumlusu');
  readonly stockWizardSearchQuery = signal<string>('');

  readonly bulkStockWizardStep = signal<number>(1);
  readonly bulkStockWizardInput = signal<string>('');
  readonly bulkStockWizardParsedItems = signal<StockWizardParsedItem[]>([]);
  readonly bulkStockWizardPersonel = signal<string>('');
  readonly bulkStockWizardNotes = signal<string>('');
  readonly bulkStockWizardCreateMovement = signal<boolean>(true);
  readonly bulkStockWizardCreateMissing = signal<boolean>(true);
  readonly missingDecision = signal<'pending' | 'all' | 'custom' | 'none'>('pending');
  readonly missingGroupMode = signal<MissingGroupMode>('name');
  readonly bulkStockWizardMatchCriteria = signal<WizardMatchCriteria>('sku');
  readonly bulkStockWizardSearch = signal<string>('');
  readonly loadedFileName = signal<string>('');
  readonly loadedFileFormat = signal<WizardSourceFormat>(null);
  readonly lastSaveSummary = signal({ updatedCount: 0, createdCount: 0, skippedCount: 0 });
  readonly bulkUpdateProgress = signal<number>(0);
  readonly isBulkStockWizardProcessing = signal<boolean>(false);

  readonly inputDiagnostics = computed(() =>
    analyzeWizardInputDiagnostics(this.bulkStockWizardInput(), this.store.stokKartlari(), this.bulkStockWizardMatchCriteria(), this.loadedFileFormat())
  );
  readonly filteredParsedItems = computed(() =>
    filterParsedWizardItems(this.bulkStockWizardParsedItems(), this.bulkStockWizardSearch())
  );
  readonly filteredMatchedItems = computed(() => this.filteredParsedItems().filter(i => i.found));
  readonly groupedMissingItems = computed(() =>
    groupMissingWizardItems(this.filteredParsedItems().filter(i => !i.found), this.missingGroupMode())
  );
  readonly filteredWizardStocks = computed(() => {
    const q = this.stockWizardSearchQuery().toLowerCase().trim();
    const list = this.store.stokKartlari();
    return q ? list.filter(st => st.productName.toLowerCase().includes(q) || st.productCode.toLowerCase().includes(q) || Boolean(st.barcode?.toLowerCase().includes(q))) : list;
  });

  openStockWizard(type: 'Giriş' | 'Çıkış'): void {
    this.stockWizardType.set(type); this.stockWizardStep.set(1); this.stockWizardSelectedProduct.set(null);
    this.stockWizardQty.set(0); this.stockWizardNotes.set(''); this.stockWizardSearchQuery.set(''); this.isStockWizardOpen.set(true);
  }
  closeStockWizard(): void { this.isStockWizardOpen.set(false); }
  selectProductForWizard(product: StokKarti): void { this.stockWizardSelectedProduct.set(product); this.stockWizardStep.set(2); }
  getStockBalance(productCode: string): number { return this.store.getStockBalance(productCode); }

  async confirmWizardMovement(): Promise<void> {
    const product = this.stockWizardSelectedProduct();
    const qty = Number(this.stockWizardQty());
    if (!product || !Number.isFinite(qty) || qty <= 0) return;
    const stk = this.store.stokKartlari().find(s => s.productCode === product.productCode);
    const actualStock = stk ? stk.initialQty || 0 : 0;
    if (this.stockWizardType() === 'Çıkış' && qty > actualStock) { alert(`Yetersiz stok! Mevcut: ${actualStock} ${product.unit}`); return; }
    const newMovement = buildQuickWizardMovement(product, this.stockWizardType(), qty, this.ui.todayIsoDate, this.stockWizardLocation(), this.stockWizardPersonel(), this.stockWizardNotes());
    const ops: AtomicWriteOperation[] = [{ colName: 'stokHareketleri', id: newMovement.id, data: newMovement as unknown as Record<string, unknown> }];
    if (stk) ops.unshift({ colName: 'stoklar', id: stk.id, data: { ...stk, initialQty: this.stockWizardType() === 'Giriş' ? actualStock + qty : Math.max(0, actualStock - qty) } as unknown as Record<string, unknown> });
    await this.store.db.commitAtomic(ops);
    this.stockWizardStep.set(3);
  }

  setManualWizardInput(value: string): void {
    this.bulkStockWizardInput.set(value);
    if (!value.trim()) { this.loadedFileName.set(''); this.loadedFileFormat.set(null); }
  }

  analyzeStockWizardInput(): void {
    const input = this.bulkStockWizardInput().trim();
    if (!input) { alert('Lütfen düzenlenecek stok listesini yapıştırın veya Excel dosyası yükleyin.'); return; }
    const parsed = analyzeByCriteria(input, this.store.stokKartlari(), this.bulkStockWizardMatchCriteria())
      .map(item => (item.found ? item : { ...item, selectedToAdd: false }));
    if (parsed.length === 0) { alert('Geçerli bir ürün satırı bulunamadı. Lütfen formatı kontrol edin.'); return; }
    this.bulkStockWizardParsedItems.set(parsed);
    const hasMissing = parsed.some(i => !i.found && i.isNewRecord);
    this.missingDecision.set(hasMissing && this.bulkStockWizardCreateMissing() ? 'pending' : 'none');
    this.bulkStockWizardStep.set(2);
  }

  proceedFromMatchedStep(): void { this.bulkStockWizardStep.set(this.getUnmatchedWizardItemsCount() > 0 ? 3 : 4); }
  goBackFromAuditStep(): void { this.bulkStockWizardStep.set(this.getUnmatchedWizardItemsCount() > 0 ? 3 : 2); }
  selectAllMissingItems(): void {
    this.bulkStockWizardCreateMissing.set(true); this.missingDecision.set('all');
    this.bulkStockWizardParsedItems.update(items => items.map(i => (!i.found && i.isNewRecord ? { ...i, selectedToAdd: true } : i)));
  }
  deselectAllMissingItems(): void {
    this.missingDecision.set('none');
    this.bulkStockWizardParsedItems.update(items => items.map(i => (!i.found && i.isNewRecord ? { ...i, selectedToAdd: false } : i)));
  }
  openCustomMissingSelection(): void { this.bulkStockWizardCreateMissing.set(true); this.missingDecision.set('custom'); }
  toggleMissingItemSelection(target: StockWizardParsedItem): void {
    this.bulkStockWizardCreateMissing.set(true); this.missingDecision.set('custom');
    this.bulkStockWizardParsedItems.update(items => items.map(i => (i === target ? { ...i, selectedToAdd: !i.selectedToAdd } : i)));
  }
  setMissingGroupSelection(groupItems: StockWizardParsedItem[], selected: boolean): void {
    const set = new Set(groupItems);
    this.bulkStockWizardCreateMissing.set(true); this.missingDecision.set('custom');
    this.bulkStockWizardParsedItems.update(items => items.map(i => (set.has(i) && !i.found && i.isNewRecord ? { ...i, selectedToAdd: selected } : i)));
  }
  updateParsedItemQty(index: number, rawValue: number): void {
    const newQty = Number.isFinite(rawValue) ? rawValue : 0;
    this.bulkStockWizardParsedItems.update(items => items.map((item, i) => (i === index ? { ...item, newQty, delta: newQty - item.currentQty } : item)));
  }

  async saveStockWizard(): Promise<void> {
    const allItems = this.bulkStockWizardParsedItems();
    const actionable = allItems.filter(i => (i.found && i.card) || (!i.found && i.isNewRecord && i.selectedToAdd === true));
    if (actionable.length === 0) { alert('Güncellenecek veya eklenecek seçili stok kaydı bulunmamaktadır.'); return; }
    this.isBulkStockWizardProcessing.set(true); this.bulkUpdateProgress.set(15);
    try {
      const personnel = this.bulkStockWizardPersonel().trim() || 'Sistem Sihirbazı';
      const plan = buildStockWizardSavePlan(actionable, this.ui.todayIsoDate, personnel, this.bulkStockWizardNotes().trim(), this.getTotalWizardDelta(), { createMissing: this.getNewWizardItemsCount() > 0 });
      const movements = this.bulkStockWizardCreateMovement() ? plan.steps.map(s => s.movement).filter((m): m is StokHareketi => m !== null) : [];
      const ops: AtomicWriteOperation[] = [
        ...plan.steps.map(s => ({ colName: 'stoklar' as const, id: s.updatedCard.id, data: s.updatedCard as unknown as Record<string, unknown> })),
        ...movements.map(m => ({ colName: 'stokHareketleri' as const, id: m.id, data: m as unknown as Record<string, unknown> })),
        { colName: 'stokSayimRaporlar', id: plan.report.id, data: plan.report as unknown as Record<string, unknown> }
      ];
      this.bulkUpdateProgress.set(55);
      await this.store.db.commitAtomic(ops);
      this.bulkUpdateProgress.set(100);
      this.lastSaveSummary.set({ updatedCount: plan.updatedCount, createdCount: plan.createdCount, skippedCount: Math.max(0, allItems.length - plan.updatedCount - plan.createdCount) });
      this.bulkStockWizardStep.set(5);
    } catch (err: unknown) {
      console.error(err); alert('Stoklar güncellenirken bir hata oluştu: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      this.bulkUpdateProgress.set(0); this.isBulkStockWizardProcessing.set(false);
    }
  }

  downloadWizardPdfReport(): void {
    const items = this.bulkStockWizardParsedItems();
    if (items.length > 0) void generateStockWizardPdf({ items, personel: this.bulkStockWizardPersonel(), notes: this.bulkStockWizardNotes() });
  }
  downloadWizardExcelReport(): void { downloadWizardCsvReport(this.bulkStockWizardParsedItems()); }
  getTodayDateString(): string { return new Date().toLocaleDateString('tr-TR'); }
  getMatchedWizardItemsCount(): number { return this.bulkStockWizardParsedItems().filter(i => i.found).length; }
  getUnmatchedWizardItemsCount(): number { return this.bulkStockWizardParsedItems().filter(i => !i.found).length; }
  getUnmatchedWizardItems(): StockWizardParsedItem[] { return this.bulkStockWizardParsedItems().filter(i => !i.found); }
  getSelectedNewWizardItems(): StockWizardParsedItem[] { return this.bulkStockWizardParsedItems().filter(i => !i.found && i.isNewRecord && i.selectedToAdd === true); }
  getSkippedWizardItems(): StockWizardParsedItem[] { return this.bulkStockWizardParsedItems().filter(i => !i.found && i.selectedToAdd !== true); }
  getNewWizardItemsCount(): number { return this.getSelectedNewWizardItems().length; }
  getSkippedWizardItemsCount(): number { return this.getSkippedWizardItems().length; }
  getTotalWizardDelta(): number { return this.bulkStockWizardParsedItems().filter(i => i.found || (i.isNewRecord && i.selectedToAdd === true)).reduce((acc, i) => acc + (i.delta || 0), 0); }

  loadStockWizardFile(file: File): void {
    const reader = new FileReader();
    reader.onload = e => {
      const buf = e.target?.result as ArrayBuffer | undefined;
      if (!buf) return;
      try {
        if (isSpreadsheetFileName(file.name)) {
          const parsed = parseXlsxBufferToText(buf);
          if (!parsed.text.trim()) { alert('Excel dosyasında okunabilir veri satırı bulunamadı.'); return; }
          this.loadedFileName.set(file.name); this.loadedFileFormat.set('xlsx'); this.bulkStockWizardInput.set(parsed.text);
        } else {
          this.loadedFileName.set(file.name); this.loadedFileFormat.set('csv'); this.bulkStockWizardInput.set(decodeWizardTextBuffer(buf) || '');
        }
      } catch (err: unknown) { console.error(err); alert('Dosya okunamadı: ' + (err instanceof Error ? err.message : String(err))); }
    };
    reader.readAsArrayBuffer(file);
  }
  onStockWizardFileSelected(event: Event): void {
    event.stopPropagation();
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    this.loadStockWizardFile(file);
    if (input) input.value = '';
  }
  downloadSampleWizardCsv(): void { downloadSampleWizardCsvFile(this.store.stokKartlari()); }
  downloadSampleWizardXlsx(): void { downloadSampleWizardXlsxFile(this.store.stokKartlari()); }
  appendNotePreset(preset: string): void {
    const cur = this.bulkStockWizardNotes().trim();
    if (!cur.includes(preset)) this.bulkStockWizardNotes.set(cur ? `${cur} • ${preset}` : preset);
  }
  resetBulkWizard(): void {
    this.bulkStockWizardStep.set(1); this.bulkStockWizardInput.set(''); this.bulkStockWizardParsedItems.set([]);
    this.bulkStockWizardSearch.set(''); this.loadedFileName.set(''); this.loadedFileFormat.set(null); this.missingDecision.set('pending');
  }
  goToStoklarTab(): void { this.ui.activeTab.set('stoklar'); this.ui.isStoklarMenuExpanded.set(true); }
}
