import { Injectable, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Cari } from '../../../models';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { convertToTry } from '../../../core/domain/currency.utils';
import { getOrderTotalWithVat } from '../../../core/domain/order-summary.utils';
import { computeVendorKpis } from '../../../core/domain/vendor-kpi.utils';
import { computeCariAnalizSummary } from '../logic/cari-analytics.utils';
import { computeAvgCariVade, computeCariStatements } from '../logic/cari-statements.utils';

@Injectable({ providedIn: 'root' })
export class CariService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  readonly cariSearchQuery = signal<string>('');
  readonly cariListSearchQuery = signal<string>('');
  readonly isCariModalOpen = signal<boolean>(false);
  readonly editingCari = signal<Cari | null>(null);

  readonly cariForm = new FormGroup({
    id: new FormControl(''),
    name: new FormControl('', Validators.required),
    phone: new FormControl(''),
    address: new FormControl(''),
    taxNo: new FormControl('')
  });

  readonly filteredCariler = computed(() => {
    const list = this.store.cariler();
    const query = this.cariListSearchQuery().toLowerCase().trim();
    if (!query) return list;
    return list.filter(
      c =>
        c.name.toLowerCase().includes(query) ||
        (c.phone && c.phone.toLowerCase().includes(query)) ||
        (c.taxNo && c.taxNo.toLowerCase().includes(query))
    );
  });

  readonly vendorKpis = computed(() => computeVendorKpis(this.store.cariler(), this.store.siparisler()));
  readonly cariAnalizSummary = computed(() => computeCariAnalizSummary(this.vendorKpis()));

  readonly allCariStatements = computed(() =>
    computeCariStatements(
      this.store.cariler(),
      this.store.cariMovements(),
      this.store.siparisler(),
      this.store.subcontractingWorks(),
      this.store.mutabakatRecords(),
      this.ui.todayIsoDate
    )
  );

  readonly cariStatements = computed(() => {
    const filter = this.cariSearchQuery().toLowerCase();
    const all = this.allCariStatements();
    if (!filter) return all;
    return all.filter(
      c => (c.name || '').toLowerCase().includes(filter) || (c.taxNo || '').toLowerCase().includes(filter)
    );
  });

  readonly cariBalanceList = this.cariStatements;

  readonly totalCariBalance = computed(() =>
    this.cariStatements().reduce((sum, s) => sum + s.totalBalance, 0)
  );

  readonly totalCariOverdue = computed(() =>
    this.cariStatements().reduce((sum, s) => sum + (s.overdueAmount || 0), 0)
  );

  readonly avgCariVade = computed(() => computeAvgCariVade(this.store.siparisler()));

  getOrdersCountByCari(cariId: string): number {
    return this.store.siparisler().filter(s => s.cariId === cariId).length;
  }

  getTotalSpendByCari(cariId: string): number {
    return this.store
      .siparisler()
      .filter(s => s.cariId === cariId && !s.cancelled)
      .reduce((sum, order) => sum + convertToTry(getOrderTotalWithVat(order), order.currency), 0);
  }

  openNewCariModal(): void {
    this.editingCari.set(null);
    this.cariForm.reset({ id: '', name: '', phone: '', address: '', taxNo: '' });
    this.isCariModalOpen.set(true);
  }

  openEditCariModal(c: Cari): void {
    this.editingCari.set(c);
    this.cariForm.reset({
      id: c.id,
      name: c.name,
      phone: c.phone || '',
      address: c.address || '',
      taxNo: c.taxNo || ''
    });
    this.isCariModalOpen.set(true);
  }

  closeCariModal(): void {
    this.isCariModalOpen.set(false);
  }

  async saveCari(): Promise<void> {
    if (this.cariForm.invalid) {
      alert('Lütfen Cari Adı alanını doldurun.');
      return;
    }

    const data = this.cariForm.value;
    const editing = this.editingCari();

    const cari: Cari = {
      id: editing ? editing.id : 'c_' + Date.now().toString(),
      name: data.name!,
      phone: data.phone || undefined,
      address: data.address || undefined,
      taxNo: data.taxNo || undefined
    };

    await this.store.db.saveCari(cari);
    this.isCariModalOpen.set(false);
  }

  deleteCari(id: string, event: Event, onDeleted?: (cariId: string) => void): void {
    event.stopPropagation();

    const count = this.getOrdersCountByCari(id);
    if (count > 0) {
      alert(
        `Bu cariye ait ${count} adet sipariş kaydı bulunduğundan silemezsiniz. Önce siparişleri siliniz veya iptal ediniz.`
      );
      return;
    }

    this.ui.showConfirm('Cariyi Sil', 'Bu cariyi silmek istediğinize emin misiniz?', async () => {
      await this.store.db.deleteCari(id);
      onDeleted?.(id);
    });
  }
}
