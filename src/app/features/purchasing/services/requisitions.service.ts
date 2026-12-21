import { Injectable, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { AutoReorderItem, Requisition, StokKarti } from '../../../models';
import { computeAutoReorderProposals } from '../logic/auto-reorder.utils';
import { buildAutoReorderRequisition, buildQuickCriticalRequisition } from '../logic/purchasing-builders.utils';
import { exportRequisitionsListToPdf } from '../logic/purchasing-export.utils';
import { buildBulkDeleteConfirmMessage, pruneDeletedSelection, resolveBulkDeleteTargets, toggleFilteredSelection, toggleSelectionId } from '../logic/requisition-selection.utils';
import { computeRequisitionDepartments, computeRequisitionStats, filterAndSortRequisitions } from '../logic/requisition-stats.utils';
import { computeProductCompactInfo, computeStockIndicators } from '../logic/stock-indicators.utils';

@Injectable({ providedIn: 'root' })
export class RequisitionsService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  readonly requisitionSearchQuery = signal<string>('');
  readonly requisitionUrgencyFilter = signal<string>('All');
  readonly requisitionStatusFilter = signal<string>('All');
  readonly requisitionDeptFilter = signal<string>('All');
  readonly selectedRequisitionIds = signal<string[]>([]);
  readonly isBulkDeleting = signal<boolean>(false);
  readonly reqBasket = signal<Partial<Requisition>[]>([]);
  readonly stockSearchInModal = signal<string>('');
  readonly isRequisitionModalOpen = signal<boolean>(false);
  readonly editingRequisition = signal<Requisition | null>(null);
  readonly selectedStockInRequisitionModal = signal<any | null>(null);
  readonly isRequisitionStatsModalOpen = signal<boolean>(false);
  readonly isRequisitionCriticalModalOpen = signal<boolean>(false);
  readonly selectedRequisitionForDetail = signal<Requisition | null>(null);
  readonly isRequisitionDetailModalOpen = signal<boolean>(false);
  readonly isAutoReorderModalOpen = signal<boolean>(false);
  readonly autoReorderProposedItems = signal<AutoReorderItem[]>([]);

  readonly requisitionForm = new FormGroup({
    id: new FormControl(''),
    productName: new FormControl('', Validators.required),
    productCode: new FormControl(''),
    quantity: new FormControl<number | null>(1, [Validators.required, Validators.min(1)]),
    urgency: new FormControl<'Kritik' | 'Yüksek' | 'Normal'>('Normal'),
    requestor: new FormControl(''),
    date: new FormControl(''),
    notes: new FormControl('')
  });

  readonly filteredRequisitions = computed(() =>
    filterAndSortRequisitions(this.store.requisitions(), this.requisitionSearchQuery(), this.requisitionUrgencyFilter(), this.requisitionStatusFilter(), this.requisitionDeptFilter())
  );
  readonly requisitionDepartments = computed(() => computeRequisitionDepartments(this.store.requisitions()));
  readonly requisitionStats = computed(() => computeRequisitionStats(this.store.requisitions()));
  readonly selectedExistingRequisitionIds = computed(() => resolveBulkDeleteTargets(this.selectedRequisitionIds(), this.store.requisitions()));
  readonly filteredStocksInModal = computed(() => {
    const q = this.stockSearchInModal().toLowerCase();
    const list = this.store.stoklar();
    return q ? list.filter(s => s.productName.toLowerCase().includes(q) || s.productCode?.toLowerCase().includes(q) || s.barcode?.toLowerCase().includes(q)).slice(0, 50) : list.slice(0, 50);
  });

  clearFilters(): void {
    this.requisitionSearchQuery.set(''); this.requisitionUrgencyFilter.set('All');
    this.requisitionStatusFilter.set('All'); this.requisitionDeptFilter.set('All');
  }

  getStockIndicators(stock: any) { return computeStockIndicators(stock, this.store.requisitions(), this.store.plannedOrders(), this.store.siparisler(), this.store.stokHareketleri()); }
  getProductCompactInfo(productName: string) { return computeProductCompactInfo(productName, this.store.stoklar(), this.store.siparisler()); }

  selectStockForRequisition(stock: StokKarti): void {
    this.requisitionForm.patchValue({ productName: stock.productName, productCode: stock.productCode });
    this.selectedStockInRequisitionModal.set(this.store.stoklar().find(s => s.id === stock.id) || stock);
    this.stockSearchInModal.set('');
  }

  applyWizardSuggestion(shortageQty: number, monthlyUsage: number): void {
    this.requisitionForm.patchValue({ quantity: shortageQty > 0 ? shortageQty : monthlyUsage });
  }

  addToRequisitionBasket(): void {
    if (this.requisitionForm.invalid) { this.requisitionForm.markAllAsTouched(); return; }
    const val = this.requisitionForm.getRawValue();
    this.reqBasket.update(b => [...b, {
      id: 'tmp_' + Math.random().toString(36).substring(2, 9), productName: val.productName!, productCode: val.productCode || undefined,
      quantity: Number(val.quantity!), urgency: val.urgency || 'Normal', notes: val.notes || undefined,
      requestor: val.requestor || 'Birim Belirtilmedi', date: val.date || this.ui.todayIsoDate, status: 'Beklemede'
    }]);
    this.requisitionForm.patchValue({ productName: '', productCode: '', quantity: 1, notes: '' });
  }

  removeFromRequisitionBasket(id: string): void { this.reqBasket.update(b => b.filter(i => i.id !== id)); }
  toggleRequisitionSelection(id: string): void { this.selectedRequisitionIds.update(ids => toggleSelectionId(ids, id)); }
  isRequisitionSelected(id: string): boolean { return this.selectedRequisitionIds().includes(id); }
  toggleAllFilteredRequisitions(): void {
    this.selectedRequisitionIds.update(ids => toggleFilteredSelection(ids, this.filteredRequisitions().map(r => r.id)));
  }

  openRequisitionDetail(re: Requisition): void { this.selectedRequisitionForDetail.set(re); this.isRequisitionDetailModalOpen.set(true); }

  async updateRequisitionStatus(re: Requisition, newStatus: Requisition['status']): Promise<void> {
    const updated: Requisition = { ...re, status: newStatus };
    await this.store.db.saveTalep(updated);
    if (this.selectedRequisitionForDetail()?.id === re.id) this.selectedRequisitionForDetail.set(updated);
  }

  exportRequisitionsPDF(): void { exportRequisitionsListToPdf(this.filteredRequisitions()); }

  runAutoReorderAnalysis(): void {
    this.autoReorderProposedItems.set(computeAutoReorderProposals(this.store.stoklar(), this.store.requisitions(), this.store.plannedOrders(), this.store.siparisler()));
    this.isAutoReorderModalOpen.set(true);
  }

  async saveBulkAutoReorderRequisitions(): Promise<void> {
    const selected = this.autoReorderProposedItems().filter(item => item.selected && item.suggestedQty > 0);
    if (selected.length === 0) { alert("Lütfen en az bir adet seçili ve miktarı 0'dan büyük ürün belirtin."); return; }
    await this.store.db.saveTalepler(selected.map(item => buildAutoReorderRequisition(item, this.ui.todayIsoDate)));
    alert(`${selected.length} adet yeni satın alma talebi başarıyla oluşturuldu ve sisteme kaydedildi.`);
    this.isAutoReorderModalOpen.set(false);
  }

  updateProposedItem(index: number, key: string, value: any): void {
    this.autoReorderProposedItems.update(items => items.map((it, i) => (i === index ? { ...it, [key]: value } : it)));
  }

  toggleAllProposedItems(checked: boolean): void {
    this.autoReorderProposedItems.update(items => items.map(item => ({ ...item, selected: checked })));
  }

  openNewRequisitionModal(): void {
    this.editingRequisition.set(null); this.reqBasket.set([]); this.selectedStockInRequisitionModal.set(null);
    this.requisitionForm.reset({ id: '', productName: '', productCode: '', quantity: 1, urgency: 'Normal', notes: '', requestor: '', date: this.ui.todayIsoDate });
    this.isRequisitionModalOpen.set(true);
  }

  openEditRequisitionModal(re: Requisition, event: Event): void {
    event.stopPropagation();
    this.editingRequisition.set(re);
    this.requisitionForm.patchValue({ id: re.id, productName: re.productName, productCode: re.productCode || '', quantity: re.quantity, urgency: re.urgency, notes: re.notes || '', requestor: re.requestor, date: re.date });
    const match = this.store.stoklar().find(s => s.productName.toLowerCase().trim() === re.productName.toLowerCase().trim() || (re.productCode && s.productCode?.toLowerCase().trim() === re.productCode.toLowerCase().trim()));
    this.selectedStockInRequisitionModal.set(match || null);
    this.isRequisitionModalOpen.set(true);
  }

  openQuickPurchase(st: any): void {
    if (!st) return;
    const suggestedQty = Math.max(1, (st.safetyStock > 0 ? st.safetyStock * 2 : 50) - (st.currentStock ?? st.initialQty ?? 0));
    this.editingRequisition.set(null); this.reqBasket.set([]); this.selectedStockInRequisitionModal.set(st);
    this.requisitionForm.reset({ id: '', productName: st.productName || '', productCode: st.productCode || '', quantity: suggestedQty, urgency: 'Kritik', notes: `Kritik stok alarmı üzerinden hızlı tedarik talebi (Mevcut: ${st.currentStock ?? st.initialQty ?? 0}, Emniyet: ${st.safetyStock ?? 0}).`, requestor: 'Stok Kontrol', date: this.ui.todayIsoDate });
    this.isRequisitionModalOpen.set(true);
  }

  async saveRequisition(): Promise<void> {
    const data = this.requisitionForm.getRawValue();
    if (data.id && this.reqBasket().length === 0) {
      const existing = this.store.requisitions().find(r => r.id === data.id)!;
      await this.store.db.saveTalep({ ...existing, productName: data.productName!, productCode: data.productCode || undefined, quantity: Number(data.quantity!), urgency: data.urgency || 'Normal', requestor: data.requestor || 'Birim Belirtilmedi', date: data.date || this.ui.todayIsoDate, notes: data.notes || undefined });
      this.isRequisitionModalOpen.set(false);
      return;
    }
    if (data.productName) {
      if (this.requisitionForm.valid) this.addToRequisitionBasket();
      else { this.requisitionForm.markAllAsTouched(); return; }
    }
    const finalBasket = this.reqBasket();
    if (finalBasket.length === 0) { alert('Lütfen en az bir ürün adı doldurun veya listeye ekleyin.'); return; }
    const toCreate: Requisition[] = finalBasket.map(item => ({
      id: 're_' + Math.random().toString(36).substring(2, 9), productName: item.productName!, productCode: item.productCode,
      quantity: item.quantity!, urgency: (item.urgency || 'Normal') as any, requestor: item.requestor || 'Birim Belirtilmedi',
      date: item.date || this.ui.todayIsoDate, status: 'Beklemede', notes: item.notes || undefined
    }));
    await this.store.db.saveTalepler(toCreate);
    this.reqBasket.set([]); this.isRequisitionModalOpen.set(false);
    alert(`${finalBasket.length} adet satın alma talebi başarıyla oluşturuldu.`);
  }

  deleteRequisition(id: string, event: Event): void {
    event.stopPropagation();
    this.ui.showConfirm('Hammadde Satın Alma Talebini Sil', 'Bu talep kaydını silmek istediğinize emin misiniz?', async () => {
      await this.store.db.deleteTalep(id);
      this.selectedRequisitionIds.update(ids => pruneDeletedSelection(ids, [id]));
      if (this.selectedRequisitionForDetail()?.id === id) this.isRequisitionDetailModalOpen.set(false);
    });
  }

  deleteSelectedRequisitions(): void {
    const targets = this.selectedExistingRequisitionIds();
    if (targets.length === 0 || this.isBulkDeleting()) return;
    this.ui.showConfirm('Seçili Talepleri Toplu Sil', buildBulkDeleteConfirmMessage(targets.length), async () => {
      this.isBulkDeleting.set(true);
      try {
        await this.store.db.deleteTalepler(targets);
        this.selectedRequisitionIds.update(ids => pruneDeletedSelection(ids, targets));
        const detailId = this.selectedRequisitionForDetail()?.id;
        if (detailId && targets.includes(detailId)) this.isRequisitionDetailModalOpen.set(false);
      } finally { this.isBulkDeleting.set(false); }
    });
  }

  async createQuickRequisitionForStock(st: any): Promise<void> {
    await this.store.db.saveTalep(buildQuickCriticalRequisition(st, this.ui.todayIsoDate, 'Envanter Alarmları', 'Emniyet limiti altına düştüğü için hızlı panelden eklendi.', st.safetyStock * 2 || 100));
    alert('Satın alma talebi listeye eklendi.');
  }

  async createQuickRequisitionFromUnderStock(st: any, event: Event): Promise<void> {
    event.stopPropagation();
    const qty = st.safetyStock * 2 - st.currentStock > 0 ? st.safetyStock * 2 - st.currentStock : st.safetyStock;
    await this.store.db.saveTalep(buildQuickCriticalRequisition(st, this.ui.todayIsoDate, 'Envanter Alerji Motoru', `Emniyet Stoğu Talebidir. Emniyet limiti: ${st.safetyStock}, Mevcut stok: ${st.currentStock}`, qty, 'Yüksek'));
    this.ui.activeTab.set('talep_listesi');
    alert(`Talep listesine '${st.productName}' için ${qty} adet otomatik tedarik talebi eklendi!`);
  }

  async autoCreateRequisitionsFromCriticalStocks(): Promise<void> {
    const criticals = this.store.stoklar().filter(s => s.isCritical);
    if (criticals.length === 0) { alert('Emniyet stoğu limitinin altında olan herhangi bir ürün bulunamadı.'); return; }
    const existingNames = new Set(this.store.requisitions().filter(r => r.status === 'Beklemede').map(r => r.productName.toLowerCase()));
    const toCreate = criticals
      .filter(s => !existingNames.has(s.productName.toLowerCase()))
      .map(s => buildQuickCriticalRequisition(s, this.ui.todayIsoDate, 'Envanter Alarmları', 'Depo stok seviyesi emniyet sınırının altına düştüğü için otomatik oluşturuldu.', s.safetyStock > 0 ? s.safetyStock * 2 : 100));
    if (toCreate.length > 0) await this.store.db.saveTalepler(toCreate);
    alert(toCreate.length > 0 ? `${toCreate.length} kritik stok ürünü için otomatik satın alma talebi başarıyla oluşturuldu.` : 'Kritik seviyedeki tüm ürünler için zaten aktif açık talepler mevcuttur.');
  }
}
