import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { getNextCariFasonNo, getNextGeneralFasonNo } from '../../../core/domain/order-summary.utils';
import { generateFasonReportPdf } from '../../../core/pdf/fason-pdf.utils';
import { StokKarti, SubcontractingOrder, SubcontractingWork } from '../../../models';
import { FasonSubTab, SelectedSubcontractingItem, computeFasonStats, filterSubWorks, groupSubWorksByOrder } from '../logic/fason-operations.utils';
import { buildSubcontractingSubmission } from '../logic/fason-submission.utils';
import { buildDeleteReturnStockPayload, buildMarkDeliveredPayload, buildReceiveSubcontractingPayload, exportFasonWorksToExcel } from '../logic/fason-actions.utils';
import {
  createEditSubcontractingForm,
  createReceiveSubcontractingForm,
  createSubcontractingForm,
  filterCarisByQuery,
  filterStocksByModalQuery,
  getInvalidSubcontractingFieldLabels,
  lookupFasonPriceForCari,
  toggleSubcontractingStockItem
} from '../logic/fason-forms.utils';

@Injectable({ providedIn: 'root' })
export class FasonService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly fasonSubTab = signal<FasonSubTab>('open');
  readonly selectedSubIdForFilter = signal<string>('');
  readonly selectedSubcontractorCariId = signal<string>('');
  readonly isOrderDetailModalOpen = signal<boolean>(false);
  readonly selectedOrderFasonNo = signal<string | null>(null);
  readonly isSubcontractingModalOpen = signal<boolean>(false);
  readonly fasonModalLeftTab = signal<'stock' | 'manual'>('stock');
  readonly stockSearchInModal = signal<string>('');
  readonly subcontractorSearchQuery = signal<string>('');
  readonly showSubcontractorDropdown = signal<boolean>(false);
  readonly selectedSubcontractingItems = signal<SelectedSubcontractingItem[]>([]);
  readonly manualFasonProductName = signal<string>('');
  readonly manualFasonProductCode = signal<string>('');
  readonly manualFasonQty = signal<number>(1);
  readonly manualFasonUnit = signal<string>('Adet');
  readonly manualFasonPrice = signal<number>(0);
  readonly manualFasonCurrency = signal<'₺' | '$' | '€'>('₺');
  readonly isReceiveModalOpen = signal<boolean>(false);
  readonly receivingWorkName = signal<string>('');
  readonly receivingWorkCode = signal<string>('');
  readonly receivingWorkTotalQty = signal<number>(0);
  readonly isEditSubcontractingModalOpen = signal<boolean>(false);

  readonly subcontractingForm = createSubcontractingForm();
  readonly receiveSubcontractingForm = createReceiveSubcontractingForm();
  readonly editSubcontractingForm = createEditSubcontractingForm();

  readonly bekleyenFasonList = computed(() => this.store.subcontractingWorks().filter(w => w.status !== 'TESLİM ALINDI' && w.status !== 'İPTAL'));
  readonly fasonStats = computed(() => computeFasonStats(this.store.subcontractingWorks()));
  readonly filteredSubWorks = computed(() => filterSubWorks(this.store.subcontractingWorks(), this.fasonSubTab(), this.selectedSubIdForFilter()));
  readonly groupedSubWorks = computed(() => groupSubWorksByOrder(this.filteredSubWorks()));
  readonly selectedOrder = computed(() => { const n = this.selectedOrderFasonNo(); return n ? (this.groupedSubWorks().find(g => g.fasonNo === n) || null) : null; });
  readonly fasonFilteredCaris = computed(() => filterCarisByQuery(this.store.cariler(), this.subcontractorSearchQuery()));
  readonly subcontractorFormCariName = computed(() => { const id = this.selectedSubcontractorCariId(); return id ? (this.store.cariler().find(c => c.id === id)?.name || '') : ''; });
  readonly filteredStocksInModal = computed(() => filterStocksByModalQuery(this.store.stoklar(), this.stockSearchInModal()));

  constructor() {
    this.selectedSubcontractorCariId.set(this.subcontractingForm.get('subcontractorId')?.value || '');
    this.subcontractingForm.get('subcontractorId')?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(subId => {
      this.selectedSubcontractorCariId.set(subId || '');
      if (subId && !this.subcontractingForm.get('id')?.value) {
        this.subcontractingForm.patchValue({ cariFasonNo: this.getNextCariFasonNo(subId) });
      }
    });
  }

  openOrderDetails(order: SubcontractingOrder): void { this.selectedOrderFasonNo.set(order.fasonNo); this.isOrderDetailModalOpen.set(true); }
  setFasonCari(id: string): void { this.subcontractingForm.get('subcontractorId')?.setValue(id); this.showSubcontractorDropdown.set(false); this.subcontractorSearchQuery.set(''); }
  getNextGeneralFasonNo(): string { return getNextGeneralFasonNo(this.store.subcontractingWorks()); }
  getNextCariFasonNo(cariId: string): string { return getNextCariFasonNo(this.store.cariler(), this.store.subcontractingWorks(), cariId); }
  getProductFasonPriceForSelectedCari(code: string) { return lookupFasonPriceForCari(this.subcontractingForm.get('subcontractorId')?.value, code, this.store.cariFasonFiyatlar(), this.store.stokKartlari()); }
  isStockSelectedForSub(code: string): boolean { return this.selectedSubcontractingItems().some(i => i.productCode === code); }
  toggleStockForSub(stock: StokKarti): void { this.selectedSubcontractingItems.update(cur => toggleSubcontractingStockItem(cur, stock, this.getProductFasonPriceForSelectedCari(stock.productCode))); }
  updateSubcontractingItemQty(code: string, qty: number | string): void { const v = Math.max(1, Number(qty)); this.selectedSubcontractingItems.update(l => l.map(i => i.productCode === code ? { ...i, quantity: v } : i)); }
  updateSubcontractingItemPrice(code: string, price: number | string): void { const v = Math.max(0, Number(price)); this.selectedSubcontractingItems.update(l => l.map(i => i.productCode === code ? { ...i, price: v } : i)); }
  updateSubcontractingItemCurrency(code: string, currency: '₺' | '$' | '€'): void { this.selectedSubcontractingItems.update(l => l.map(i => i.productCode === code ? { ...i, currency } : i)); }
  removeSubcontractingItem(code: string): void { this.selectedSubcontractingItems.update(l => l.filter(i => i.productCode !== code)); }

  addManualSubcontractingItem(): void {
    const name = this.manualFasonProductName().trim();
    const code = this.manualFasonProductCode().trim();
    if (!name || !code) { alert('Lütfen Ürün Adı ve Ürün Kodu alanlarını doldurunuz.'); return; }
    if (this.selectedSubcontractingItems().some(i => i.productCode.toLowerCase() === code.toLowerCase())) { alert('Bu ürün kodu zaten seçilenler listesinde ekli.'); return; }
    const price = this.manualFasonPrice() || this.getProductFasonPriceForSelectedCari(code).price;
    this.selectedSubcontractingItems.update(cur => [...cur, { productCode: code, productName: name, quantity: this.manualFasonQty(), unit: this.manualFasonUnit().trim(), price, currency: this.manualFasonCurrency() || '₺' }]);
    this.manualFasonProductName.set(''); this.manualFasonProductCode.set(''); this.manualFasonQty.set(1); this.manualFasonUnit.set('Adet'); this.manualFasonPrice.set(0); this.manualFasonCurrency.set('₺');
  }

  openNewSubcontractingModal(): void {
    this.selectedSubcontractingItems.set([]); this.fasonModalLeftTab.set('stock');
    this.manualFasonProductName.set(''); this.manualFasonProductCode.set(''); this.manualFasonQty.set(1); this.manualFasonUnit.set('Adet');
    const defaultSubId = this.store.cariler()[0]?.id || '';
    const expectedStr = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    this.subcontractingForm.reset({ id: '', sentDate: this.ui.todayIsoDate, expectedDate: expectedStr, quantity: 1, fasonNo: this.getNextGeneralFasonNo(), subcontractorId: defaultSubId, cariFasonNo: this.getNextCariFasonNo(defaultSubId), productCode: '', productName: '', notes: '' });
    this.selectedSubcontractorCariId.set(defaultSubId);
    this.isSubcontractingModalOpen.set(true);
  }

  async saveSubcontractingWork(): Promise<void> {
    if (this.subcontractingForm.invalid) {
      this.subcontractingForm.markAllAsTouched();
      alert(`Lütfen tüm zorunlu alanları doldurun:\n- ${getInvalidSubcontractingFieldLabels(this.subcontractingForm).join('\n- ')}`);
      return;
    }
    const items = this.selectedSubcontractingItems();
    if (items.length === 0) { alert('Lütfen sol taraftaki ürün listesinden en az bir ürün seçiniz.'); return; }
    const p = buildSubcontractingSubmission({ formValue: this.subcontractingForm.getRawValue(), items, cariler: this.store.cariler(), works: this.store.subcontractingWorks(), cariFasonFiyatlar: this.store.cariFasonFiyatlar(), stokKartlari: this.store.stokKartlari(), today: this.ui.todayIsoDate });
    for (const f of p.priceUpdates) await this.store.db.saveCariFasonFiyat(f);
    for (const w of p.newWorks) await this.store.db.saveFasonIs(w);
    for (const s of p.stockUpdates) await this.store.db.saveStok(s);
    for (const m of p.stockMovements) await this.store.db.saveStokHareketi(m);
    this.isSubcontractingModalOpen.set(false); this.selectedSubcontractingItems.set([]);
    alert(`${p.newWorks.length} adet fason iş kaydı sıralı seri numaralarıyla başarıyla oluşturuldu ve fasoncu için stok çıkışı yapıldı.`);
  }

  receiveSubcontractingWork(id: string): void {
    const w = this.store.subcontractingWorks().find(x => x.id === id);
    if (!w) return;
    this.receivingWorkName.set(w.productName); this.receivingWorkCode.set(w.productCode); this.receivingWorkTotalQty.set(w.quantity);
    this.receiveSubcontractingForm.reset({ id, receivedQty: w.quantity - (w.receivedQty || 0), receivedDate: this.ui.todayIsoDate, notes: '' });
    this.isReceiveModalOpen.set(true);
  }

  async confirmReceiveSubcontractingWork(): Promise<void> {
    if (this.receiveSubcontractingForm.invalid) { this.receiveSubcontractingForm.markAllAsTouched(); return; }
    const val = this.receiveSubcontractingForm.getRawValue();
    const w = this.store.subcontractingWorks().find(x => x.id === val.id);
    if (!w) return;
    const qty = Number(val.receivedQty || 0);
    const p = buildReceiveSubcontractingPayload(w, qty, val.receivedDate || this.ui.todayIsoDate, val.notes || '', this.store.stokKartlari());
    await this.store.db.saveFasonIs(p.updatedWork);
    if (p.updatedStock) await this.store.db.saveStok(p.updatedStock);
    if (p.stockMovement) await this.store.db.saveStokHareketi(p.stockMovement);
    this.isReceiveModalOpen.set(false);
    alert(`${w.productName} fasoncudan teslim alındı, ${qty} adet ürün stok kartına eklendi.`);
  }

  openEditSubcontractingModal(id: string): void { this.editSubcontractingWork(id); }
  editSubcontractingWork(id: string): void {
    const w = this.store.subcontractingWorks().find(x => x.id === id);
    if (!w) return;
    this.editSubcontractingForm.reset({ id, quantity: w.quantity, expectedDate: w.expectedDate, notes: w.notes, status: w.status });
    this.isEditSubcontractingModalOpen.set(true);
  }

  async confirmEditSubcontractingWork(): Promise<void> {
    if (this.editSubcontractingForm.invalid) { this.editSubcontractingForm.markAllAsTouched(); return; }
    const val = this.editSubcontractingForm.getRawValue();
    const w = this.store.subcontractingWorks().find(x => x.id === val.id);
    if (!w) return;
    await this.store.db.saveFasonIs({ ...w, quantity: Number(val.quantity), expectedDate: val.expectedDate || w.expectedDate, notes: val.notes || w.notes, status: val.status as SubcontractingWork['status'] });
    this.isEditSubcontractingModalOpen.set(false);
  }

  deleteSubcontractingWork(id: string): void {
    const w = this.store.subcontractingWorks().find(x => x.id === id);
    if (!w) return;
    this.ui.showConfirm('Fason Kaydını Sil', 'Bu fason kaydını silmek istediğinize emin misiniz?', async () => {
      const ret = buildDeleteReturnStockPayload(w, this.ui.todayIsoDate, this.store.stokKartlari());
      if (ret) {
        if (ret.updatedStock) await this.store.db.saveStok(ret.updatedStock);
        await this.store.db.saveStokHareketi(ret.stockMovement);
      }
      await this.store.db.deleteFasonIs(id);
      alert('Fason iş kaydı silindi ve stok kartı güncellendi.');
    });
  }

  async markAsDeliveredSubWork(w: SubcontractingWork): Promise<void> {
    const p = buildMarkDeliveredPayload(w, this.ui.todayIsoDate, this.store.stokKartlari());
    await this.store.db.saveFasonIs(p.updatedWork);
    if (p.updatedStock) await this.store.db.saveStok(p.updatedStock);
    if (p.stockMovement) await this.store.db.saveStokHareketi(p.stockMovement);
  }

  async exportFasonPdf(): Promise<void> { await this.exportFasonListToPdf(); }
  async exportFasonListToPdf(): Promise<void> {
    const t = this.ui.todayIsoDate;
    await generateFasonReportPdf('AKTİF FASON SÜREÇLERİ RAPORU', `Rapor Tarihi: ${t} | Sinerji Karar Destek Sistemi`, this.filteredSubWorks(), `Fason_Surecleri_Raporu_${t}.pdf`);
  }
  async exportOrderDetailsPdf(order: SubcontractingOrder): Promise<void> {
    await generateFasonReportPdf(`FASON SİPARİŞ DETAYI: ${order.fasonNo}`, `Tedarikçi: ${order.subcontractorName} | Rapor Tarihi: ${this.ui.todayIsoDate}`, order.items, `Fason_Detay_${order.fasonNo}.pdf`);
  }
  exportFasonListToExcel(): void { exportFasonWorksToExcel(this.filteredSubWorks(), this.ui.todayIsoDate); }
  printSubcontractingOrder(work: SubcontractingWork, event?: Event): void {
    event?.stopPropagation();
    this.ui.activePrintData.set({ work });
    this.ui.activePrintType.set('fason');
  }
}
