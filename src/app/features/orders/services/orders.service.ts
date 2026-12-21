import { Injectable, computed, inject, signal } from '@angular/core';
import type { Siparis } from '../../../models';
import { finalizeOrderFinancials } from '../../../core/domain/financial-document.utils';
import { isOrderFullyDelivered } from '../../../core/domain/order-status.utils';
import { getCleanOrderNotes } from '../../../core/domain/order-summary.utils';
import { generatePendingOrdersPdf } from '../../../core/pdf/pending-orders-pdf.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { filterAndSortOrders } from '../logic/order-filter.utils';
import { computeSiparisDefteriStats } from '../logic/order-stats.utils';

@Injectable({ providedIn: 'root' })
export class OrdersService {
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);

  readonly searchQuery = signal<string>('');
  readonly selectedCariFilter = signal<string>('ALL');
  readonly selectedStatusFilter = signal<string>('ALL');
  readonly selectedSortColumn = signal<string>('date');
  readonly isSortAsc = signal<boolean>(false);
  readonly selectedOrderIds = signal<string[]>([]);

  readonly showSiparisDashboard = signal<boolean>(true);
  readonly showOnlyLate = signal<boolean>(false);
  readonly showHighValue = signal<boolean>(false);
  readonly showOnlyForeignCurrency = signal<boolean>(false);

  readonly homeCariSearchQuery = signal<string>('');
  readonly showHomeCariDropdown = signal<boolean>(false);

  readonly homeFilteredCaris = computed(() => {
    const query = this.homeCariSearchQuery().toLowerCase().trim();
    return this.store.cariler().filter(c => c.name.toLowerCase().includes(query));
  });

  readonly filteredSiparisler = computed(() =>
    filterAndSortOrders(
      this.store.siparisler(),
      {
        query: this.searchQuery(),
        cariFilter: this.selectedCariFilter(),
        statusFilter: this.selectedStatusFilter(),
        showOnlyLate: this.showOnlyLate(),
        showHighValue: this.showHighValue(),
        showOnlyForeignCurrency: this.showOnlyForeignCurrency(),
        sortColumn: this.selectedSortColumn(),
        isSortAsc: this.isSortAsc()
      },
      id => this.store.getCariName(id)
    )
  );

  readonly activeFilteredSiparisler = computed(() =>
    this.filteredSiparisler().filter(o => !isOrderFullyDelivered(o))
  );

  readonly completedFilteredSiparisler = computed(() =>
    this.filteredSiparisler().filter(o => isOrderFullyDelivered(o))
  );

  readonly siparisDefteriStats = computed(() =>
    computeSiparisDefteriStats(
      this.store.siparisler(),
      this.store.cariler(),
      this.store.stoklar()
    )
  );

  setHomeCariFilter(id: string): void {
    this.selectedCariFilter.set(id);
    this.showHomeCariDropdown.set(false);
    this.homeCariSearchQuery.set('');
  }

  clearSmartFilters(): void {
    this.showOnlyLate.set(false);
    this.showHighValue.set(false);
    this.showOnlyForeignCurrency.set(false);
  }

  isOrderSelected(id: string): boolean {
    return this.selectedOrderIds().includes(id);
  }

  toggleOrderSelection(id: string, event: Event): void {
    event.stopPropagation();
    const current = this.selectedOrderIds();
    if (current.includes(id)) {
      this.selectedOrderIds.set(current.filter(x => x !== id));
    } else {
      this.selectedOrderIds.set([...current, id]);
    }
  }

  toggleAllActiveOrdersSelection(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const visibleIds = this.activeFilteredSiparisler().map(o => o.id);
    const current = this.selectedOrderIds();
    if (checked) {
      this.selectedOrderIds.set(Array.from(new Set([...current, ...visibleIds])));
    } else {
      this.selectedOrderIds.set(current.filter(x => !visibleIds.includes(x)));
    }
  }

  deleteSelectedOrders(): void {
    const selected = this.selectedOrderIds();
    if (selected.length === 0) return;
    this.ui.showConfirm(
      'Seçilenleri Toplu Sil',
      `Seçilen ${selected.length} adet sipariş kaydını ve altındaki tüm teslimatları kalıcı olarak silmek istediğinize emin misiniz?`,
      async () => {
        await this.store.db.deleteSiparisler(selected);
        this.selectedOrderIds.set([]);
      }
    );
  }

  deleteOrder(id: string, event: Event): void {
    event.stopPropagation();
    this.ui.showConfirm(
      'Siparişi Sil',
      'Bu sipariş kaydını ve altındaki tüm teslimat kayıtlarını kalıcı olarak silmek istediğinize emin misiniz?',
      async () => {
        await this.store.db.deleteSiparis(id);
        this.selectedOrderIds.update(current => current.filter(x => x !== id));
      }
    );
  }

  async closeOrder(id: string, event: Event): Promise<void> {
    event.stopPropagation();
    this.ui.showConfirm(
      'Siparişi Kapat',
      'Bu siparişi kapatmak istediğinize emin misiniz? Kalan ürünler teslim alınmamış sayılacak ve bakiye buna göre hesaplanacaktır.',
      async () => {
        const order = this.store.siparisler().find(o => o.id === id);
        if (order) {
          const updatedOrder: Siparis = order.finalizedAt
            ? { ...order, isClosed: true, siparisDurumu: 'Tamamlandı' }
            : finalizeOrderFinancials(order, {
                fxDate: this.ui.todayIsoDate,
                fxSource: 'SYSTEM_DEFAULT',
                finalizedAt: new Date().toISOString()
              });
          await this.store.db.saveSiparis(updatedOrder);
          this.store.siparisler.update(current =>
            current.map(o => (o.id === id ? updatedOrder : o))
          );
        }
      }
    );
  }

  toggleCancelOrder(order: Siparis, event: Event): void {
    event.stopPropagation();
    const actText = order.cancelled ? 'aktif hale getirmek' : 'iptal etmek';
    this.ui.showConfirm(
      order.cancelled ? 'Siparişi Aktifleştir' : 'Siparişi İptal Et',
      `Bu siparişi ${actText} istediğinize emin misiniz?`,
      async () => {
        const updatedOrder: Siparis = {
          ...order,
          cancelled: !order.cancelled,
          siparisDurumu: !order.cancelled ? 'İptal Edildi' : 'Sipariş Verildi'
        };
        await this.store.db.saveSiparis(updatedOrder);
      }
    );
  }

  async exportPendingOrdersReport(): Promise<void> {
    await generatePendingOrdersPdf({
      orders: this.activeFilteredSiparisler(),
      getCariName: id => this.store.getCariName(id),
      getCleanOrderNotes: notes => getCleanOrderNotes(notes),
      selectedCariFilter: this.selectedCariFilter(),
      searchQuery: this.searchQuery()
    });
  }
}
