import { Injectable, inject, signal } from '@angular/core';
import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import type { Siparis, SiparisKalem } from '../../../models';
import { getItemRemainingQty } from '../../../core/domain/order-math.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { buildAddDeliveryPayload, buildDeleteDeliveryPayload } from '../logic/order-delivery.utils';

@Injectable({ providedIn: 'root' })
export class OrderDeliveryService {
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);

  readonly isDeliveryModalOpen = signal<boolean>(false);
  readonly selectedOrderForDelivery = signal<Siparis | null>(null);
  readonly selectedItemForDelivery = signal<SiparisKalem | null>(null);

  readonly deliveryDate = signal<string>('');
  readonly deliveryQty = signal<number>(0);
  readonly deliveryNote = signal<string>('');

  openDeliveryModal(order: Siparis, item: SiparisKalem, event?: Event): void {
    event?.stopPropagation();
    this.selectedOrderForDelivery.set(order);
    this.selectedItemForDelivery.set(item);

    const todayStr = new Date().toISOString().split('T')[0];
    this.deliveryDate.set(todayStr);
    this.deliveryQty.set(getItemRemainingQty(item));
    this.deliveryNote.set('');
    this.isDeliveryModalOpen.set(true);
  }

  addDelivery(): void {
    const qty = this.deliveryQty();
    const date = this.deliveryDate();
    const note = this.deliveryNote();

    if (!date) {
      alert('Lütfen teslimat tarihini girin.');
      return;
    }
    if (qty <= 0) {
      alert('Teslim alınan miktar sıfırdan büyük olmalıdır.');
      return;
    }

    const order = this.selectedOrderForDelivery();
    const item = this.selectedItemForDelivery();
    if (!order || !item) return;

    const limit = getItemRemainingQty(item);

    const saveFn = async () => {
      const res = buildAddDeliveryPayload({
        order, item, qty, date, note,
        stokKartlari: this.store.stokKartlari(),
        siparisler: this.store.siparisler()
      });
      const ops: AtomicWriteOperation[] = [
        { colName: 'stokHareketleri', id: res.stockMovement.id, data: res.stockMovement as unknown as Record<string, unknown> },
        { colName: 'siparisler', id: res.updatedOrder.id, data: res.updatedOrder as unknown as Record<string, unknown> }
      ];
      if (res.updatedStok) {
        ops.unshift({ colName: 'stoklar', id: res.updatedStok.id, data: res.updatedStok as unknown as Record<string, unknown> });
      }
      await this.store.db.commitAtomic(ops);
      this.selectedOrderForDelivery.set(res.updatedOrder);
      this.selectedItemForDelivery.set(res.updatedItem);
      this.deliveryQty.set(getItemRemainingQty(res.updatedItem));
      this.deliveryNote.set('');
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
      void saveFn();
    }
  }

  deleteDelivery(delId: string): void {
    const order = this.selectedOrderForDelivery();
    const item = this.selectedItemForDelivery();
    if (!order || !item) return;

    this.ui.showConfirm(
      'Teslimatı Sil',
      'Bu teslimat kaydını silmek istediğinize emin misiniz?',
      async () => {
        const res = buildDeleteDeliveryPayload({
          order, item, delId,
          stokKartlari: this.store.stokKartlari(),
          stokHareketleri: this.store.stokHareketleri(),
          siparisler: this.store.siparisler()
        });
        const ops: AtomicWriteOperation[] = [
          { colName: 'siparisler', id: res.updatedOrder.id, data: res.updatedOrder as unknown as Record<string, unknown> }
        ];
        if (res.updatedStok) {
          ops.unshift({ colName: 'stoklar', id: res.updatedStok.id, data: res.updatedStok as unknown as Record<string, unknown> });
        }
        if (res.movementToDeleteId) {
          ops.push({ colName: 'stokHareketleri', id: res.movementToDeleteId, data: {}, mode: 'delete' });
        }
        await this.store.db.commitAtomic(ops);
        this.store.siparisler.set(res.updatedSiparisler);
        this.selectedOrderForDelivery.set(res.updatedOrder);
        this.selectedItemForDelivery.set(res.updatedItem);
        this.deliveryQty.set(getItemRemainingQty(res.updatedItem));
      }
    );
  }

  closeDeliveryModal(): void {
    this.isDeliveryModalOpen.set(false);
    this.selectedOrderForDelivery.set(null);
    this.selectedItemForDelivery.set(null);
  }
}
