import { Injectable, inject, signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { PlannedOrder, Requisition } from '../../../models';
import {
  buildGroupedPlannedOrder,
  buildRestoredRequisition,
  buildSiparisFromApprovedPlan
} from '../logic/purchasing-builders.utils';
import { RequisitionsService } from './requisitions.service';

@Injectable({ providedIn: 'root' })
export class PlannedOrdersService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);
  private readonly reqs = inject(RequisitionsService);

  readonly planningSubTab = signal<'projeksiyonlar'>('projeksiyonlar');
  readonly isPlannedModalOpen = signal<boolean>(false);
  readonly plannedModalMode = signal<'Wizard' | 'Form'>('Form');
  readonly editingPlanned = signal<PlannedOrder | null>(null);
  readonly isPlanningWizardOpen = signal<boolean>(false);
  readonly planningStep = signal<'strategy' | 'processing' | 'review'>('strategy');
  readonly planningList = signal<any[]>([]);
  readonly planningSuggestions = signal<any[]>([]);
  readonly wizardStep = signal<number>(1);
  readonly wizardListName = signal<string>('');
  readonly activeQuoteGroup = signal<PlannedOrder | null>(null);

  readonly planningForm = new FormGroup({
    search: new FormControl(''),
    qty: new FormControl(0)
  });

  readonly plannedOrderForm = new FormGroup({
    id: new FormControl(''),
    productName: new FormControl('', Validators.required),
    productCode: new FormControl(''),
    targetCariId: new FormControl(''),
    estimatedQuantity: new FormControl<number>(10, [Validators.min(0)]),
    estimatedCost: new FormControl<number>(100, [Validators.min(0)]),
    currency: new FormControl<'₺' | '$' | '€'>('₺', Validators.required),
    plannedDate: new FormControl(''),
    priority: new FormControl<'Düşük' | 'Orta' | 'Yüksek' | 'Kritik'>('Orta', Validators.required),
    notes: new FormControl(''),
    stage: new FormControl<'Draft' | 'Onay Bekliyor' | 'Onaylandı' | 'Siparişe Dönüştürüldü'>('Draft', Validators.required)
  });

  getPlannedOrderTotal(pl: PlannedOrder): number {
    return (pl.items || []).reduce((sum, item) => sum + item.quantity * item.price, 0);
  }

  getLatestPurchaseInfo(productName: string) {
    const matches: { price: number; cari: string; date: string }[] = [];
    this.store.siparisler().forEach(s => {
      s.items.forEach(item => {
        if (item.productName === productName) matches.push({ price: item.price, cari: this.store.getCariName(s.cariId), date: s.date });
      });
    });
    return matches.length > 0 ? matches.sort((a, b) => b.date.localeCompare(a.date))[0] : null;
  }

  openRequisitionWizard(): void {
    this.reqs.selectedRequisitionIds.set([]);
    this.wizardStep.set(1);
    this.plannedModalMode.set('Wizard');
    this.isPlannedModalOpen.set(true);
  }

  async createRequisitionList(name: string): Promise<void> {
    const selectedIds = this.reqs.selectedRequisitionIds();
    const selectedReqs = this.store.requisitions().filter(r => selectedIds.includes(r.id));
    if (selectedReqs.length === 0) return;

    this.store.requisitionLists.set([
      ...this.store.requisitionLists(),
      { id: Date.now().toString(), name, items: selectedReqs.map(r => ({ requisitionId: r.id, quantity: r.quantity })) }
    ]);
    const grouped = buildGroupedPlannedOrder(selectedReqs, this.ui.todayIsoDate, name, 'Talep listesinden oluşturuldu.');
    const ops: AtomicWriteOperation[] = [
      { colName: 'plannedOrders', id: grouped.id, data: grouped as unknown as Record<string, unknown> },
      ...selectedIds.map(id => ({ colName: 'talepler' as const, id, data: {}, mode: 'delete' as const }))
    ];
    await this.store.db.commitAtomic(ops);
    this.reqs.selectedRequisitionIds.set([]);
    this.wizardStep.set(1);
    this.isPlannedModalOpen.set(false);
  }

  async createPlannedOrderFromSelected(): Promise<void> {
    const selectedIds = this.reqs.selectedRequisitionIds();
    const selectedReqs = this.store.requisitions().filter(r => selectedIds.includes(r.id));
    if (selectedReqs.length === 0) return;

    const urgencies = selectedReqs.map(r => r.urgency);
    const priority: PlannedOrder['priority'] = urgencies.includes('Kritik') ? 'Kritik' : urgencies.includes('Yüksek') ? 'Yüksek' : 'Orta';
    const notes = selectedReqs.map(r => `• ${r.productName} (${r.quantity} Adet)`).join('\n');
    const grouped = buildGroupedPlannedOrder(selectedReqs, this.ui.todayIsoDate, `${selectedReqs.length} Kalemlik Satın Alma Grubu`, notes, priority, 'po_');
    const ops: AtomicWriteOperation[] = [
      { colName: 'plannedOrders', id: grouped.id, data: grouped as unknown as Record<string, unknown> },
      ...selectedIds.map(id => ({ colName: 'talepler' as const, id, data: {}, mode: 'delete' as const }))
    ];
    await this.store.db.commitAtomic(ops);
    this.reqs.selectedRequisitionIds.set([]);
    alert('Seçilen talepler başarıyla Sipariş Planlama sayfasına aktarıldı.');
  }

  async convertRequisitionToPlanned(re: Requisition, event: Event): Promise<void> {
    event.stopPropagation();
    this.editingPlanned.set(null);
    this.plannedModalMode.set('Form');
    this.plannedOrderForm.reset({
      id: '', productName: `Grup: ${re.productName}`, productCode: re.productCode || 'N/A', targetCariId: '',
      estimatedQuantity: re.quantity, estimatedCost: 0, currency: '₺', plannedDate: this.ui.todayIsoDate,
      priority: re.urgency === 'Kritik' ? 'Kritik' : re.urgency === 'Yüksek' ? 'Yüksek' : 'Orta',
      notes: `[Talepten Aktarıldı] ${re.notes || ''}`, stage: 'Draft'
    });
    this.isPlannedModalOpen.set(true);
    await this.store.db.saveTalep({ ...re, status: 'Sipariş Geçildi' });
    this.ui.activeTab.set('planlama');
  }

  openPlanningWizard(): void { this.isPlanningWizardOpen.set(true); this.planningStep.set('strategy'); this.planningList.set([]); }

  findPlanningStockByInput(input: string): void {
    if (!input) { this.planningSuggestions.set([]); return; }
    const q = input.toLowerCase();
    this.planningSuggestions.set(
      this.store.stokKartlari().filter(st => st.productCode.toLowerCase().includes(q) || st.barcode?.toLowerCase().includes(q) || st.productName.toLowerCase().includes(q)).slice(0, 5)
    );
  }

  selectPlanningSuggestion(stok: any): void { this.planningForm.patchValue({ search: stok.productCode, qty: 1 }); this.planningSuggestions.set([]); }

  addToPlanningList(): void {
    const { search, qty } = this.planningForm.value;
    const s = this.store.stokKartlari().find(st => st.productCode === search || st.barcode === search || st.productName === search);
    if (s) {
      this.planningList.update(list => [...list, { id: s.id, productCode: s.productCode, productName: s.productName, plannedQty: Number(qty) }]);
      this.planningForm.patchValue({ search: '', qty: 0 });
    }
  }

  removeFromPlanningList(itemToRemove: any): void {
    this.planningList.update(list => list.filter(i => i.id !== itemToRemove.id));
    this.store.db.saveTalep(buildRestoredRequisition(itemToRemove.productName, itemToRemove.productCode, itemToRemove.plannedQty, this.ui.todayIsoDate));
  }

  savePlanning(): void {
    const today = this.ui.todayIsoDate;
    this.store.db.savePlannedOrder({
      id: 'pl_' + Date.now(), title: 'Planlanan Sipariş - ' + today, plannedDate: today, priority: 'Orta', currency: '₺', stage: 'Draft',
      items: this.planningList().map(i => ({ id: 'pli_' + Math.random(), productName: i.productName, productCode: i.productCode, quantity: i.plannedQty, price: 0, quotes: [], targetCariId: '' }))
    });
    this.isPlanningWizardOpen.set(false);
  }

  openNewPlannedModal(): void {
    this.editingPlanned.set(null); this.plannedModalMode.set('Form');
    this.plannedOrderForm.reset({
      id: '', productName: '', productCode: 'PR-' + Math.floor(100 + Math.random() * 900),
      targetCariId: this.store.cariler()[0]?.id || '', estimatedQuantity: 10, estimatedCost: 100,
      currency: '₺', plannedDate: this.ui.todayIsoDate, priority: 'Orta', notes: '', stage: 'Draft'
    });
    this.isPlannedModalOpen.set(true);
  }

  openEditPlannedModal(pl: PlannedOrder, event: Event): void {
    event.stopPropagation();
    this.editingPlanned.set(pl); this.plannedModalMode.set('Form');
    this.plannedOrderForm.patchValue({ id: pl.id, productName: pl.title, plannedDate: pl.plannedDate, priority: pl.priority, notes: pl.notes || '', stage: pl.stage });
    this.isPlannedModalOpen.set(true);
  }

  async savePlannedOrder(): Promise<void> {
    if (this.plannedOrderForm.invalid) { this.plannedOrderForm.markAllAsTouched(); return; }
    const data = this.plannedOrderForm.getRawValue();
    const editing = this.store.plannedOrders().find(pl => pl.id === data.id);
    const updatedItems = editing ? [...editing.items] : [];
    const base = { productName: data.productName!, productCode: data.productCode || '', quantity: Number(data.estimatedQuantity!), price: Number(data.estimatedCost!), targetCariId: data.targetCariId || '' };
    if (updatedItems.length > 0) updatedItems[0] = { ...updatedItems[0], ...base };
    else updatedItems.push({ id: 'item_' + Date.now(), ...base, quotes: [] });

    await this.store.db.savePlannedOrder({
      id: data.id || 'pl_' + Date.now().toString(), title: data.productName!, items: updatedItems,
      currency: data.currency! as any, plannedDate: data.plannedDate!, priority: data.priority! as any, notes: data.notes || undefined, stage: data.stage! as any
    });
    this.isPlannedModalOpen.set(false);
  }

  deletePlannedOrder(id: string, event: Event): void {
    event.stopPropagation();
    this.ui.showConfirm('Planlanan Siparişi Sil', 'Bu planlanan siparişi silmek istediğinize emin misiniz?', async () => { await this.store.db.deletePlannedOrder(id); });
  }

  async setPlannedStage(pl: PlannedOrder, stage: PlannedOrder['stage']): Promise<void> {
    await this.store.db.savePlannedOrder({ ...pl, stage });
  }

  async placeOrderFromApprovedPlan(pl: PlannedOrder): Promise<void> {
    const supplierName = this.store.cariler().find(c => c.id === pl.items[0]?.targetCariId)?.name || 'Bilinmeyen Tedarikçi';
    const newSiparis = buildSiparisFromApprovedPlan(pl, this.store.siparisler().length, this.ui.todayIsoDate);
    await this.store.db.commitAtomic([
      { colName: 'siparisler', id: newSiparis.id, data: newSiparis as unknown as Record<string, unknown> },
      { colName: 'plannedOrders', id: pl.id, data: {}, mode: 'delete' }
    ]);
    alert(`${supplierName} adına ${newSiparis.orderNo} numaralı sipariş başarıyla oluşturuldu ve Açık Siparişlere taşındı.`);
  }
}
