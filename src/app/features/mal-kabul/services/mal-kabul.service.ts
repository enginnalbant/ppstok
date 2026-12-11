import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { getItemRemainingQty } from '../../../core/domain/order-math.utils';
import { isOrderFullyDelivered } from '../../../core/domain/order-status.utils';
import { SiparisKalem } from '../../../models';
import { buildFasonMalKabulPayload, buildSiparisMalKabulPayload } from '../logic/mal-kabul-submit.utils';
import {
  SerbestKabulItem,
  buildSerbestMalKabulPayload,
  mergeSerbestKabulItem
} from '../logic/mal-kabul-serbest.utils';

@Injectable({ providedIn: 'root' })
export class MalKabulService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  readonly malKabulTab = signal<'siparis' | 'fason' | 'serbest'>('siparis');

  // 1. Siparişli Giriş
  readonly selectedSiparisIdForKabul = signal<string>('');
  readonly selectedSiparisItemForKabul = signal<SiparisKalem | null>(null);
  readonly siparisKabulQty = signal<number>(0);
  readonly siparisKabulDate = signal<string>(this.ui.todayIsoDate);
  readonly siparisKabulNotes = signal<string>('');

  // 2. Fason Girişi
  readonly selectedFasonIdForKabul = signal<string>('');
  readonly fasonKabulQty = signal<number>(0);
  readonly fasonKabulDate = signal<string>(this.ui.todayIsoDate);
  readonly fasonKabulNotes = signal<string>('');

  // 3. Siparişsiz / Serbest Giriş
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

  readonly serbestKabulTotalBill = computed(() =>
    this.serbestKabulItems().reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  );
  readonly bekleyenSiparislerList = computed(() =>
    this.store.siparisler().filter(o => !o.cancelled && !isOrderFullyDelivered(o))
  );
  readonly bekleyenFasonList = computed(() =>
    this.store.subcontractingWorks().filter(w => w.status !== 'TESLİM ALINDI' && w.status !== 'İPTAL')
  );
  readonly activeSelectedSiparis = computed(() => {
    const id = this.selectedSiparisIdForKabul();
    return id ? (this.store.siparisler().find(o => o.id === id) || null) : null;
  });
  readonly activeSelectedFason = computed(() => {
    const id = this.selectedFasonIdForKabul();
    return id ? (this.store.subcontractingWorks().find(w => w.id === id) || null) : null;
  });

  getItemRemainingQty(item?: Partial<SiparisKalem> | null): number {
    return getItemRemainingQty(item);
  }

  onSiparisKabulSelectSiparis(siparisId: string): void {
    this.selectedSiparisIdForKabul.set(siparisId);
    this.selectedSiparisItemForKabul.set(null);
    this.siparisKabulQty.set(0);
  }

  onSiparisKabulSelectItem(itemId: string): void {
    const siparis = this.activeSelectedSiparis();
    if (!siparis) return;
    const item = siparis.items.find(it => it.id === itemId);
    if (!item) return;
    this.selectedSiparisItemForKabul.set(item);
    this.siparisKabulQty.set(getItemRemainingQty(item));
  }

  async submitSiparisMalKabul(): Promise<void> {
    const orderId = this.selectedSiparisIdForKabul();
    const item = this.selectedSiparisItemForKabul();
    const qty = this.siparisKabulQty();
    const date = this.siparisKabulDate();
    const notes = this.siparisKabulNotes();

    if (!orderId || !item) { alert('Lütfen bir sipariş ve ürün kalemi seçin.'); return; }
    if (qty <= 0) { alert('Gelen miktar sıfırdan büyük olmalıdır.'); return; }
    if (!date) { alert('Lütfen kabul tarihini girin.'); return; }

    const order = this.store.siparisler().find(o => o.id === orderId);
    if (!order) return;
    const limit = getItemRemainingQty(item);

    const saveFn = async () => {
      const payload = buildSiparisMalKabulPayload(order, item, qty, date, notes, this.store.stokKartlari());
      if (payload.updatedStock) await this.store.db.saveStok(payload.updatedStock);
      await this.store.db.saveStokHareketi(payload.stockMovement);
      await this.store.db.saveSiparis(payload.updatedOrder);
      this.selectedSiparisIdForKabul.set('');
      this.selectedSiparisItemForKabul.set(null);
      this.siparisKabulQty.set(0);
      this.siparisKabulNotes.set('');
      alert(`Sipariş No ${order.orderNo} için ${qty} adet ${item.productName} başarıyla kabul edildi.`);
    };

    if (qty > limit) {
      this.ui.showConfirm(
        'Limit Aşımı Uyarısı',
        `Sipariş kalanından (${limit}) fazla miktar (${qty}) giriyorsunuz. Kabul etmek istiyor musunuz?`,
        saveFn,
        'Evet, Kabul Et',
        'Vazgeç'
      );
    } else {
      await saveFn();
    }
  }

  onFasonKabulSelectFason(fasonId: string): void {
    this.selectedFasonIdForKabul.set(fasonId);
    const fason = this.store.subcontractingWorks().find(w => w.id === fasonId);
    if (fason) {
      const remaining = fason.quantity - (fason.receivedQty || 0);
      this.fasonKabulQty.set(remaining > 0 ? remaining : 0);
    } else {
      this.fasonKabulQty.set(0);
    }
  }

  async submitFasonMalKabul(): Promise<void> {
    const fasonId = this.selectedFasonIdForKabul();
    const qty = this.fasonKabulQty();
    const date = this.fasonKabulDate();
    const notes = this.fasonKabulNotes();

    if (!fasonId) { alert('Lütfen fason iş kaydı seçin.'); return; }
    if (qty <= 0) { alert('Gelen miktar sıfırdan büyük olmalıdır.'); return; }
    if (!date) { alert('Lütfen kabul tarihini girin.'); return; }

    const fason = this.store.subcontractingWorks().find(w => w.id === fasonId);
    if (!fason) return;

    const payload = buildFasonMalKabulPayload(fason, qty, date, notes, this.store.stokKartlari());
    await this.store.db.saveFasonIs(payload.updatedWork);
    if (payload.updatedStock) await this.store.db.saveStok(payload.updatedStock);
    await this.store.db.saveStokHareketi(payload.stockMovement);

    this.selectedFasonIdForKabul.set('');
    this.fasonKabulQty.set(0);
    this.fasonKabulNotes.set('');
    alert(`Fason No ${fason.fasonNo || ''} için ${qty} adet ürün başarıyla kabul edildi.`);
  }

  addSerbestKabulItem(): void {
    const productCode = this.serbestKabulProductCode();
    const qty = this.serbestKabulQty();
    const price = this.serbestKabulPrice();
    const notes = this.serbestKabulNotes();
    if (!productCode) { alert('Lütfen bir stok kartı seçin.'); return; }
    if (qty <= 0) { alert('Miktar sıfırdan büyük olmalıdır.'); return; }
    const stk = this.store.stokKartlari().find(s => s.productCode === productCode);
    if (!stk) return;
    this.serbestKabulItems.update(cur => mergeSerbestKabulItem(cur, productCode, stk.productName, qty, price, notes));
    this.serbestKabulProductCode.set('');
    this.serbestKabulQty.set(0);
    this.serbestKabulPrice.set(0);
    this.serbestKabulNotes.set('');
  }

  removeSerbestKabulItem(id: string): void {
    this.serbestKabulItems.update(items => items.filter(item => item.id !== id));
  }

  async submitSerbestMalKabul(): Promise<void> {
    const cariId = this.serbestKabulCariId();
    const date = this.serbestKabulDate();
    const items = this.serbestKabulItems();
    if (!cariId) { alert('Lütfen bir cari kart seçin.'); return; }
    if (items.length === 0) { alert('Lütfen en az bir kabul kalemi (ürün) ekleyin.'); return; }
    if (!date) { alert('Lütfen kabul tarihini girin.'); return; }

    const cari = this.store.cariler().find(c => c.id === cariId);
    if (!cari) return;

    const payload = buildSerbestMalKabulPayload({
      cari, date, location: this.serbestKabulLocation(), personel: this.serbestKabulPersonel(),
      items, createCariMovement: this.serbestKabulCreateCariMovement(),
      stokKartlari: this.store.stokKartlari(),
      getUnit: (code, name) => this.store.getProductUnit(code, name)
    });
    for (const s of payload.stockUpdates) await this.store.db.saveStok(s);
    for (const m of payload.stockMovements) await this.store.db.saveStokHareketi(m);
    if (payload.cariMovement) await this.store.db.saveCariHareketi(payload.cariMovement);

    this.serbestKabulCariId.set(''); this.serbestKabulProductCode.set('');
    this.serbestKabulQty.set(0); this.serbestKabulNotes.set('');
    this.serbestKabulCreateCariMovement.set(false); this.serbestKabulPrice.set(0);
    this.serbestKabulItems.set([]);
    alert(`Serbest mal kabulü başarıyla işlendi:\n${payload.addedProductsInfo.join('\n')} stoklara eklendi.`);
  }
}
