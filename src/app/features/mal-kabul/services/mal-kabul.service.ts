import { Injectable, computed, inject, signal } from '@angular/core';
import { StockReceiptCommandService } from '../../../core/database/stock-receipt-command.service';
import { toDomainError } from '../../../core/domain/domain-errors.utils';
import { getItemRemainingQty } from '../../../core/domain/order-math.utils';
import { isOrderFullyDelivered } from '../../../core/domain/order-status.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { SiparisKalem } from '../../../models';
import {
  buildFasonReceivePlan,
  buildSerbestReceivePlan,
  buildSiparisReceivePlan,
  type MalKabulReceivePlan
} from '../logic/mal-kabul-command.utils';
import { type SerbestKabulItem, mergeSerbestKabulItem } from '../logic/mal-kabul-serbest.utils';

@Injectable({ providedIn: 'root' })
export class MalKabulService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);
  private readonly commands = inject(StockReceiptCommandService);

  readonly malKabulTab = signal<'siparis' | 'fason' | 'serbest'>('siparis');
  readonly submitting = signal<boolean>(false);
  readonly feedback = signal<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  readonly selectedSiparisIdForKabul = signal<string>('');
  readonly selectedSiparisItemForKabul = signal<SiparisKalem | null>(null);
  readonly siparisKabulQty = signal<number>(0);
  readonly siparisKabulDate = signal<string>(this.ui.todayIsoDate);
  readonly siparisKabulNotes = signal<string>('');

  readonly selectedFasonIdForKabul = signal<string>('');
  readonly fasonKabulQty = signal<number>(0);
  readonly fasonKabulDate = signal<string>(this.ui.todayIsoDate);
  readonly fasonKabulNotes = signal<string>('');

  readonly serbestKabulCariId = signal<string>('');
  readonly serbestKabulProductCode = signal<string>('');
  readonly serbestKabulQty = signal<number>(0);
  readonly serbestKabulDate = signal<string>(this.ui.todayIsoDate);
  readonly serbestKabulNotes = signal<string>('');
  readonly serbestKabulLocation = signal<string>('Merkez Depo');
  readonly serbestKabulPersonel = signal<string>('Mal Kabul Görevlisi');
  readonly serbestKabulCreateCariMovement = signal<boolean>(false);
  readonly serbestKabulPrice = signal<number>(0);
  readonly serbestKabulItems = signal<SerbestKabulItem[]>([]);

  readonly serbestKabulTotalBill = computed(() => this.serbestKabulItems().reduce((sum, item) => sum + item.quantity * item.unitPrice, 0));
  readonly bekleyenSiparislerList = computed(() => this.store.siparisler().filter(o => !o.cancelled && !isOrderFullyDelivered(o)));
  readonly bekleyenFasonList = computed(() => this.store.subcontractingWorks().filter(w => w.status !== 'TESLİM ALINDI' && w.status !== 'İPTAL'));
  readonly activeSelectedSiparis = computed(() => this.store.siparisler().find(o => o.id === this.selectedSiparisIdForKabul()) || null);
  readonly activeSelectedFason = computed(() => this.store.subcontractingWorks().find(w => w.id === this.selectedFasonIdForKabul()) || null);

  notify(type: 'success' | 'error' | 'info', text: string): void { this.feedback.set({ type, text }); }
  clearFeedback(): void { this.feedback.set(null); }
  getItemRemainingQty(item?: Partial<SiparisKalem> | null): number { return getItemRemainingQty(item); }

  private resolveTargetLocation(): { warehouseId: string; locationId: string } {
    const firstLoc = this.store.invDb.stockLocations()[0];
    const firstWh = this.store.invDb.warehouses()[0];
    return { warehouseId: firstLoc?.warehouseId || firstWh?.id || 'wh_merkez', locationId: firstLoc?.id || 'loc_wh1_a1' };
  }

  private async runReceive(
    buildPlan: (ctx: { nowIso: string; warehouseId: string; locationId: string }) => MalKabulReceivePlan,
    onApplied: (receiptNumber: string, plan: MalKabulReceivePlan) => void
  ): Promise<void> {
    if (this.submitting()) return;
    this.submitting.set(true);
    try {
      const nowIso = new Date().toISOString();
      const plan = buildPlan({ nowIso, ...this.resolveTargetLocation() });
      const res = await this.commands.executeReceive(plan.request);
      onApplied(res.receipt.receiptNumber, plan);
    } catch (err) {
      this.notify('error', toDomainError(err).userMessage);
    } finally {
      this.submitting.set(false);
    }
  }

  onSiparisKabulSelectSiparis(siparisId: string): void {
    this.selectedSiparisIdForKabul.set(siparisId);
    this.selectedSiparisItemForKabul.set(null);
    this.siparisKabulQty.set(0);
  }

  onSiparisKabulSelectItem(itemId: string): void {
    const item = this.activeSelectedSiparis()?.items.find(it => it.id === itemId);
    if (!item) return;
    this.selectedSiparisItemForKabul.set(item);
    this.siparisKabulQty.set(getItemRemainingQty(item));
  }

  async submitSiparisMalKabul(): Promise<void> {
    const orderId = this.selectedSiparisIdForKabul();
    const item = this.selectedSiparisItemForKabul();
    const qty = this.siparisKabulQty();
    const date = this.siparisKabulDate();
    if (!orderId || !item) { this.notify('error', 'Lütfen bir sipariş ve ürün kalemi seçin.'); return; }
    if (!Number.isFinite(qty) || qty <= 0) { this.notify('error', 'Gelen miktar sıfırdan büyük olmalıdır.'); return; }
    if (!date) { this.notify('error', 'Lütfen kabul tarihini girin.'); return; }
    const order = this.store.siparisler().find(o => o.id === orderId);
    if (!order) { this.notify('error', 'Seçili sipariş bulunamadı.'); return; }

    const execute = () => this.runReceive(
      ({ nowIso, warehouseId, locationId }) => buildSiparisReceivePlan({
        order, item, qty, date, notes: this.siparisKabulNotes(), stokKartlari: this.store.stokKartlari(),
        warehouseId, locationId, receiptId: `rcpt_sip_${Date.now()}`,
        idempotencyKey: `mk:sip:${order.id}:${item.id}:${qty}:${date}:${nowIso.slice(0, 16)}`, nowIso
      }),
      (receiptNumber, plan) => {
        this.selectedSiparisIdForKabul.set(''); this.selectedSiparisItemForKabul.set(null);
        this.siparisKabulQty.set(0); this.siparisKabulNotes.set('');
        this.notify('success', `${plan.summaryLines[0]} atomik olarak kabul edildi (Fiş: ${receiptNumber}).`);
      }
    );

    const limit = getItemRemainingQty(item);
    if (qty > limit) {
      this.ui.showConfirm(
        'Limit Aşımı Uyarısı',
        `Sipariş kalanından (${limit}) fazla miktar (${qty}) giriyorsunuz. Kabul etmek istiyor musunuz?`,
        () => { void execute(); }, 'Evet, Kabul Et', 'Vazgeç'
      );
    } else {
      await execute();
    }
  }

  onFasonKabulSelectFason(fasonId: string): void {
    this.selectedFasonIdForKabul.set(fasonId);
    const fason = this.store.subcontractingWorks().find(w => w.id === fasonId);
    const remaining = fason ? fason.quantity - (fason.receivedQty || 0) : 0;
    this.fasonKabulQty.set(remaining > 0 ? remaining : 0);
  }

  async submitFasonMalKabul(): Promise<void> {
    const fasonId = this.selectedFasonIdForKabul();
    const qty = this.fasonKabulQty();
    const date = this.fasonKabulDate();
    if (!fasonId) { this.notify('error', 'Lütfen fason iş kaydı seçin.'); return; }
    if (!Number.isFinite(qty) || qty <= 0) { this.notify('error', 'Gelen miktar sıfırdan büyük olmalıdır.'); return; }
    if (!date) { this.notify('error', 'Lütfen kabul tarihini girin.'); return; }
    const fason = this.store.subcontractingWorks().find(w => w.id === fasonId);
    if (!fason) { this.notify('error', 'Seçili fason kaydı bulunamadı.'); return; }

    await this.runReceive(
      ({ nowIso, warehouseId, locationId }) => buildFasonReceivePlan({
        fason, qty, date, notes: this.fasonKabulNotes(), stokKartlari: this.store.stokKartlari(),
        warehouseId, locationId, receiptId: `rcpt_fsn_${Date.now()}`,
        idempotencyKey: `mk:fsn:${fason.id}:${qty}:${date}:${nowIso.slice(0, 16)}`, nowIso
      }),
      (receiptNumber, plan) => {
        this.selectedFasonIdForKabul.set(''); this.fasonKabulQty.set(0); this.fasonKabulNotes.set('');
        this.notify('success', `${plan.summaryLines[0]} atomik olarak kabul edildi (Fiş: ${receiptNumber}).`);
      }
    );
  }

  addSerbestKabulItem(): void {
    const productCode = this.serbestKabulProductCode();
    const qty = this.serbestKabulQty();
    if (!productCode) { this.notify('error', 'Lütfen bir stok kartı seçin.'); return; }
    if (!Number.isFinite(qty) || qty <= 0) { this.notify('error', 'Miktar sıfırdan büyük olmalıdır.'); return; }
    const stk = this.store.stokKartlari().find(s => s.productCode === productCode);
    if (!stk) { this.notify('error', 'Seçili stok kartı bulunamadı.'); return; }
    this.serbestKabulItems.update(cur => mergeSerbestKabulItem(cur, productCode, stk.productName, qty, this.serbestKabulPrice(), this.serbestKabulNotes()));
    this.serbestKabulProductCode.set(''); this.serbestKabulQty.set(0); this.serbestKabulPrice.set(0); this.serbestKabulNotes.set('');
    this.clearFeedback();
  }

  removeSerbestKabulItem(id: string): void {
    this.serbestKabulItems.update(items => items.filter(item => item.id !== id));
  }

  async submitSerbestMalKabul(): Promise<void> {
    const cariId = this.serbestKabulCariId();
    const date = this.serbestKabulDate();
    const items = this.serbestKabulItems();
    if (!cariId) { this.notify('error', 'Lütfen bir cari kart seçin.'); return; }
    if (items.length === 0) { this.notify('error', 'Lütfen en az bir kabul kalemi (ürün) ekleyin.'); return; }
    if (!date) { this.notify('error', 'Lütfen kabul tarihini girin.'); return; }
    const cari = this.store.cariler().find(c => c.id === cariId);
    if (!cari) { this.notify('error', 'Seçili cari kart bulunamadı.'); return; }

    await this.runReceive(
      ({ nowIso, warehouseId, locationId }) => buildSerbestReceivePlan({
        cari, date, items, createCariMovement: this.serbestKabulCreateCariMovement(),
        stokKartlari: this.store.stokKartlari(), warehouseId, locationId, receiptId: `rcpt_srb_${Date.now()}`,
        idempotencyKey: `mk:srb:${cari.id}:${items.length}:${date}:${nowIso.slice(0, 16)}`, nowIso
      }),
      (receiptNumber, plan) => {
        this.serbestKabulCariId.set(''); this.serbestKabulProductCode.set(''); this.serbestKabulQty.set(0);
        this.serbestKabulNotes.set(''); this.serbestKabulCreateCariMovement.set(false);
        this.serbestKabulPrice.set(0); this.serbestKabulItems.set([]);
        this.notify('success', `Serbest mal kabulü işlendi (Fiş: ${receiptNumber}): ${plan.summaryLines.join(', ')}.`);
      }
    );
  }
}
