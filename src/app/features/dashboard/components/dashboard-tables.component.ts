import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { InventoryDashboardService, StockMovementsService } from '../../inventory/inventory.barrel';
import { PlannedOrdersService } from '../../purchasing/purchasing.barrel';
import {
  buildLiveOperationsFeed,
  LiveFeedFilter,
  LiveOperationItem
} from '../logic/dashboard-view.utils';
import { DashboardService } from '../services/dashboard.service';

@Component({
  selector: 'app-dashboard-tables',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './dashboard-tables.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class DashboardTablesComponent {
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);
  readonly dashboard = inject(DashboardService);
  readonly planned = inject(PlannedOrdersService);
  readonly stockMovements = inject(StockMovementsService);
  readonly invDash = inject(InventoryDashboardService);

  readonly searchQuery = input<string>('');
  readonly feedFilter = signal<LiveFeedFilter>('all');

  readonly filterTabs: { id: LiveFeedFilter; label: string }[] = [
    { id: 'all', label: 'Tümü' },
    { id: 'siparis', label: 'Sipariş' },
    { id: 'kritik', label: 'Kritik' },
    { id: 'hareket', label: 'Hareket' },
    { id: 'talep', label: 'Talep' }
  ];

  readonly liveFeed = computed(() =>
    buildLiveOperationsFeed(
      this.dashboard.bekleyenSiparislerList(),
      this.store.kritikStoklarList(),
      this.stockMovements.filteredStokHareketleri(),
      this.dashboard.acikTaleplerList(),
      id => this.store.getCariName(id),
      this.feedFilter(),
      this.searchQuery()
    )
  );

  openItem(item: LiveOperationItem): void {
    if (item.kind === 'siparis') {
      this.ui.activeTab.set('siparisler');
    } else if (item.kind === 'kritik') {
      this.invDash.setSubView('products');
      this.ui.activeTab.set('stoklar');
    } else if (item.kind === 'hareket') {
      this.invDash.setSubView('movements');
      this.ui.activeTab.set('stoklar');
    } else {
      this.ui.activeTab.set('talep_listesi');
    }
  }
}
