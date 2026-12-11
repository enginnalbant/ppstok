import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import type { Siparis, SiparisKalem, StokKarti } from '../../../models';
import {
  getItemDiscountAmount,
  getItemNetPayable,
  getItemTevkifatAmount,
  getItemTotalWithVat,
  getItemVatAmount,
  getItemVatBase
} from '../../../core/domain/order-math.utils';
import { getNextCariOrderNo, getNextGeneralOrderNo } from '../../../core/domain/order-summary.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import {
  applyOrderItemFieldChange,
  buildSiparisFromForm,
  copyOrderItemsForEdit,
  createEmptyOrderFormItem,
  filterStocksByQuery,
  validateOrderFormItems
} from '../logic/order-form.utils';

@Injectable({ providedIn: 'root' })
export class OrderFormService {
  readonly store = inject(AppStoreService);

  readonly isOrderModalOpen = signal<boolean>(false);
  readonly editingOrder = signal<Siparis | null>(null);
  readonly formItems = signal<Partial<SiparisKalem>[]>([]);

  readonly selectedOrderCariId = signal<string>('');
  readonly orderCariSearchQuery = signal<string>('');
  readonly showOrderCariDropdown = signal<boolean>(false);

  readonly activeProductCodeSearchRowIndex = signal<number | null>(null);
  readonly activeProductNameSearchRowIndex = signal<number | null>(null);
  readonly productCodeSearchQuery = signal<string>('');
  readonly productNameSearchQuery = signal<string>('');

  readonly orderForm = new FormGroup({
    id: new FormControl(''),
    cariId: new FormControl('', Validators.required),
    date: new FormControl(''),
    orderNo: new FormControl(''),
    cariOrderNo: new FormControl(''),
    vadeDays: new FormControl<number | null>(30, [Validators.min(0)]),
    currency: new FormControl<'₺' | '$' | '€'>('₺', Validators.required),
    notes: new FormControl(''),
    siparisDurumu: new FormControl<string>('Sipariş Verildi', Validators.required)
  });

  readonly orderFilteredCaris = computed(() => {
    const q = this.orderCariSearchQuery().toLowerCase().trim();
    const list = this.store.cariler();
    return q ? list.filter(c => c.name.toLowerCase().includes(q)) : list;
  });

  readonly orderFormCariName = computed(() => {
    const id = this.selectedOrderCariId();
    return id ? (this.store.cariler().find(c => c.id === id)?.name ?? '') : '';
  });

  readonly filteredStocksForCodeSelect = computed(() =>
    filterStocksByQuery(this.store.stokKartlari(), this.productCodeSearchQuery())
  );

  readonly filteredStocksForNameSelect = computed(() =>
    filterStocksByQuery(this.store.stokKartlari(), this.productNameSearchQuery())
  );

  readonly formTotalDiscount = computed(() => this.sumItems(getItemDiscountAmount));
  readonly formTotalVatBase = computed(() => this.sumItems(getItemVatBase));
  readonly formTotalVat = computed(() => this.sumItems(getItemVatAmount));
  readonly formTotalTevkifat = computed(() => this.sumItems(getItemTevkifatAmount));
  readonly formTotalWithVat = computed(() => this.sumItems(getItemTotalWithVat));
  readonly formNetPayable = computed(() => this.sumItems(getItemNetPayable));

  constructor() {
    this.selectedOrderCariId.set(this.orderForm.get('cariId')?.value || '');
    this.orderForm
      .get('cariId')
      ?.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(cariId => {
        this.selectedOrderCariId.set(cariId || '');
        if (cariId && !this.orderForm.get('id')?.value) {
          const nextCariNo = getNextCariOrderNo(this.store.cariler(), this.store.siparisler(), cariId);
          this.orderForm.patchValue({ cariOrderNo: nextCariNo });
        }
      });
  }

  private sumItems(fn: (item: Partial<SiparisKalem>) => number): number {
    return this.formItems().reduce((sum, item) => sum + fn(item), 0);
  }

  setOrderCari(id: string): void {
    this.orderForm.get('cariId')?.setValue(id);
    this.showOrderCariDropdown.set(false);
    this.orderCariSearchQuery.set('');
  }

  openNewOrderModal(): void {
    this.editingOrder.set(null);
    const todayStr = new Date().toISOString().split('T')[0];
    const defaultCariId = this.store.cariler().length > 0 ? this.store.cariler()[0].id : '';
    this.orderForm.reset({
      id: '',
      cariId: defaultCariId,
      date: todayStr,
      orderNo: getNextGeneralOrderNo(this.store.siparisler()),
      cariOrderNo: getNextCariOrderNo(this.store.cariler(), this.store.siparisler(), defaultCariId),
      vadeDays: null,
      currency: '₺',
      notes: '',
      siparisDurumu: 'Sipariş Verildi'
    });
    this.selectedOrderCariId.set(defaultCariId);
    this.formItems.set([createEmptyOrderFormItem('1')]);
    this.isOrderModalOpen.set(true);
  }

  openEditOrderModal(order: Siparis, event?: Event): void {
    event?.stopPropagation();
    this.editingOrder.set(order);
    this.orderForm.reset({
      id: order.id,
      cariId: order.cariId,
      date: order.date,
      orderNo: order.orderNo,
      cariOrderNo:
        order.cariOrderNo || getNextCariOrderNo(this.store.cariler(), this.store.siparisler(), order.cariId),
      vadeDays: order.vadeDays,
      currency: order.currency,
      notes: order.notes || '',
      siparisDurumu: order.siparisDurumu || (order.cancelled ? 'İptal Edildi' : 'Sipariş Verildi')
    });
    this.selectedOrderCariId.set(order.cariId);
    this.formItems.set(copyOrderItemsForEdit(order.items));
    this.isOrderModalOpen.set(true);
  }

  addFormItem(): void {
    this.formItems.update(list => [...list, createEmptyOrderFormItem()]);
  }

  removeFormItem(index: number): void {
    const list = [...this.formItems()];
    if (list.length === 1) {
      alert('Siparişte en az bir ürün kalemi bulunmalıdır.');
      return;
    }
    list.splice(index, 1);
    this.formItems.set(list);
  }

  updateItemVal(index: number, field: keyof SiparisKalem, value: unknown): void {
    const list = [...this.formItems()];
    list[index] = applyOrderItemFieldChange(list[index], field, value, this.store.stokKartlari());
    this.formItems.set(list);
  }

  selectStockItem(index: number, st: StokKarti): void {
    const list = [...this.formItems()];
    list[index] = { ...list[index], productCode: st.productCode, productName: st.productName };
    this.formItems.set(list);
    this.activeProductCodeSearchRowIndex.set(null);
    this.activeProductNameSearchRowIndex.set(null);
  }

  async saveOrder(): Promise<void> {
    if (this.orderForm.invalid) {
      alert('Lütfen tüm zorunlu genel sipariş başlığı alanlarını doldurun.');
      return;
    }
    const items = this.formItems();
    const validationErr = validateOrderFormItems(items);
    if (validationErr) {
      alert(validationErr);
      return;
    }
    const siparis = buildSiparisFromForm(this.orderForm.value, items, this.editingOrder());
    await this.store.db.saveSiparis(siparis);
    this.isOrderModalOpen.set(false);
  }
}
