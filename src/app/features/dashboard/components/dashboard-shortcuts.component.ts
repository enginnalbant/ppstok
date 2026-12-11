import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { FasonService } from '../../fason/fason.barrel';
import { BulkCountService, StockWizardService } from '../../inventory/inventory.barrel';
import { PlanningWorkspaceService, ShipmentsService } from '../../islerim/islerim.barrel';
import { BulkImportService, LocalDbService } from '../../local-db/local-db.barrel';
import { OrderFormService } from '../../orders/orders.barrel';
import { PlannedOrdersService, RequisitionsService } from '../../purchasing/purchasing.barrel';
import {
  DASHBOARD_SHORTCUTS,
  DashboardShortcutItem,
  SHORTCUT_GROUP_TABS,
  ShortcutActionId,
  ShortcutGroupId
} from '../logic/dashboard-shortcut-catalog';
import { filterDashboardShortcuts } from '../logic/dashboard-view.utils';
import { DashboardService } from '../services/dashboard.service';

@Component({
  selector: 'app-dashboard-shortcuts',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './dashboard-shortcuts.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class DashboardShortcutsComponent {
  readonly ui = inject(AppUiService);
  readonly store = inject(AppStoreService);
  readonly dashboard = inject(DashboardService);
  readonly shipments = inject(ShipmentsService);
  readonly bulkCount = inject(BulkCountService);
  readonly stockWizard = inject(StockWizardService);
  readonly planned = inject(PlannedOrdersService);
  readonly requisitions = inject(RequisitionsService);
  readonly orderForm = inject(OrderFormService);
  readonly planning = inject(PlanningWorkspaceService);
  readonly fason = inject(FasonService);
  readonly bulkImport = inject(BulkImportService);
  readonly localDb = inject(LocalDbService);

  readonly searchQuery = input<string>('');
  readonly activeGroup = signal<ShortcutGroupId>('all');
  readonly groupTabs = SHORTCUT_GROUP_TABS;
  readonly totalShortcutCount = DASHBOARD_SHORTCUTS.length;

  readonly filteredShortcuts = computed(() =>
    filterDashboardShortcuts(DASHBOARD_SHORTCUTS, this.activeGroup(), this.searchQuery())
  );

  badgeLabel(item: DashboardShortcutItem): string {
    if (item.metricKey === 'critical') {
      const n = this.store.kritikStoklarList().length;
      return n > 0 ? `${n} Öneri` : item.tag;
    }
    if (item.metricKey === 'reqs') {
      const n = this.dashboard.acikTaleplerList().length;
      return n > 0 ? `${n} Bekleyen` : item.tag;
    }
    if (item.metricKey === 'overdueShip') {
      const n = this.shipments.overdueShipments().length;
      return n > 0 ? `${n} Geciken` : item.tag;
    }
    if (item.metricKey === 'pendingFason') {
      const n = this.dashboard.bekleyenFasonList().length;
      return n > 0 ? `${n} Atölye` : item.tag;
    }
    if (item.metricKey === 'pendingOrders') {
      const n = this.dashboard.bekleyenSiparislerList().length;
      return n > 0 ? `${n} Aktif` : item.tag;
    }
    return item.tag;
  }

  executeShortcut(id: ShortcutActionId): void {
    const actions: Record<ShortcutActionId, () => void> = {
      bulk_count: () => this.bulkCount.openBulkCountModal(),
      bulk_stock_wizard: () => {
        this.ui.activeTab.set('stok_sihirbazi');
        this.stockWizard.bulkStockWizardStep.set(1);
      },
      quick_stock_in: () => this.stockWizard.openStockWizard('Giriş'),
      quick_stock_out: () => this.stockWizard.openStockWizard('Çıkış'),
      stock_ledger: () => this.ui.activeTab.set('stoklar'),
      planning_wizard: () => this.planned.openPlanningWizard(),
      requisition_wizard: () => this.planned.openRequisitionWizard(),
      auto_reorder: () => this.requisitions.runAutoReorderAnalysis(),
      quick_order: () => this.orderForm.openNewOrderModal(),
      orders_ledger: () => this.ui.activeTab.set('siparisler'),
      shipment_wizard: () => {
        this.ui.activeTab.set('islerim');
        this.planning.islerimSubTab.set('sevkiyatlar');
      },
      islerim_dashboard: () => {
        this.ui.activeTab.set('islerim');
        this.planning.islerimSubTab.set('dashboard');
      },
      logistics_planning: () => {
        this.ui.activeTab.set('islerim');
        this.planning.islerimSubTab.set('planlama');
      },
      templates: () => {
        this.ui.activeTab.set('islerim');
        this.planning.islerimSubTab.set('sablonlar');
      },
      mutabakat: () => this.ui.activeTab.set('mutabakat'),
      new_fason: () => this.fason.openNewSubcontractingModal(),
      mal_kabul: () => this.ui.activeTab.set('mal_kabul'),
      cari_analiz: () => this.ui.activeTab.set('cari_analiz'),
      bulk_import: () => this.bulkImport.openBulkImportModal('stok'),
      local_db: () => this.localDb.isLocalDbModalOpen.set(true)
    };
    actions[id]();
  }
}
