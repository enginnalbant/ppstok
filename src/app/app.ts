import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, effect, inject } from '@angular/core';
import { AuthService } from './core/database/auth.service';
import { AppStoreService } from './core/state/app-store.service';
import { AppUiService } from './core/state/app-ui.service';
import { CARI_FEATURE_COMPONENTS } from './features/cari/cari.barrel';
import { DASHBOARD_FEATURE_COMPONENTS } from './features/dashboard/dashboard.barrel';
import { FASON_FEATURE_COMPONENTS, FasonPricingService } from './features/fason/fason.barrel';
import { INVENTORY_FEATURE_COMPONENTS } from './features/inventory/inventory.barrel';
import { ISLERIM_FEATURE_COMPONENTS, PlanningWorkspaceService } from './features/islerim/islerim.barrel';
import { BulkImportService, LOCAL_DB_FEATURE_COMPONENTS } from './features/local-db/local-db.barrel';
import { MAL_KABUL_FEATURE_COMPONENTS } from './features/mal-kabul/mal-kabul.barrel';
import { PLANNING_MODAL_COMPONENTS } from './features/modals.barrel';
import { ORDERS_FEATURE_COMPONENTS, OrdersService } from './features/orders/orders.barrel';
import { PURCHASING_FEATURE_COMPONENTS, RequisitionsService } from './features/purchasing/purchasing.barrel';
import { SHELL_MODAL_COMPONENTS, SHELL_NAV_COMPONENTS, WorkspacePlatformService } from './features/shell/shell.barrel';
import { TOOLS_FEATURE_COMPONENTS } from './features/tools/tools.barrel';
import { AI_ASSISTANT_FEATURE_COMPONENTS } from './features/ai-assistant/ai-assistant.barrel';
import { AISRP_FEATURE_COMPONENTS } from './features/aisrp/aisrp.barrel';
import { PRODUCT_INTELLIGENCE_FEATURE_COMPONENTS } from './features/product-intelligence/product-intelligence.barrel';

@Component({
  selector: 'app-root',
  imports: [
    NgTemplateOutlet,
    ...SHELL_NAV_COMPONENTS,
    ...SHELL_MODAL_COMPONENTS,
    ...DASHBOARD_FEATURE_COMPONENTS,
    ...ORDERS_FEATURE_COMPONENTS,
    ...INVENTORY_FEATURE_COMPONENTS,
    ...PURCHASING_FEATURE_COMPONENTS,
    ...CARI_FEATURE_COMPONENTS,
    ...FASON_FEATURE_COMPONENTS,
    ...MAL_KABUL_FEATURE_COMPONENTS,
    ...ISLERIM_FEATURE_COMPONENTS,
    ...PLANNING_MODAL_COMPONENTS,
    ...TOOLS_FEATURE_COMPONENTS,
    ...LOCAL_DB_FEATURE_COMPONENTS,
    ...AI_ASSISTANT_FEATURE_COMPONENTS,
    ...PRODUCT_INTELLIGENCE_FEATURE_COMPONENTS,
    ...AISRP_FEATURE_COMPONENTS
  ],
  templateUrl: './app.html',
  styleUrls: ['./app.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class App implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);
  readonly workspace = inject(WorkspacePlatformService);
  private readonly orders = inject(OrdersService);
  private readonly bulkImport = inject(BulkImportService);
  private readonly fasonPricing = inject(FasonPricingService);
  private readonly requisitions = inject(RequisitionsService);
  private readonly planningWorkspace = inject(PlanningWorkspaceService);

  // Cross-domain host bridge bindings used by Cari & Inventory tabs
  readonly selectedCariFilter = this.orders.selectedCariFilter;
  readonly searchQuery = this.orders.searchQuery;
  readonly isGlassCatalogMode =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('shell') === 'catalog';

  constructor() {
    this.ui.initResizeListener();
    effect(() => {
      if (this.auth.loginRequired() && !this.auth.authReady()) return;
      const uid = this.auth.effectiveUid();
      if (uid) this.store.initSubscriptions(uid);
      else this.store.destroySubscriptions();
    });
    effect(() => {
      const tab = this.ui.activeTab();
      if (this.auth.canEnterApp()) this.store.ensureTabCollections(tab);
    });
  }

  ngOnInit(): void {
    this.auth.init();
  }

  ngOnDestroy(): void {
    this.store.destroySubscriptions();
    this.auth.destroy();
    this.ui.destroyResizeListener();
  }

  openBulkImportModal(type: 'stok' | 'cari'): void {
    this.bulkImport.openBulkImportModal(type);
  }

  openPriceListWizard(): void {
    this.fasonPricing.openPriceListWizard();
  }

  openQuickPurchase(st: any): void {
    this.requisitions.openQuickPurchase(st);
  }

  createQuickRequisitionFromUnderStock(st: any, event?: Event): void {
    void this.requisitions.createQuickRequisitionFromUnderStock(st, event ?? new Event('click'));
  }

  addCariPaymentToCalendar(statement: any): void {
    if (!statement) return;
    const dueDate = statement.nextDueInfo?.dueDate || this.ui.todayIsoDate;
    const amount = statement.nextDueInfo?.amount || Math.abs(statement.totalBalance || 0);
    this.planningWorkspace.eventFormTitle.set(`Ödeme Vadesi: ${statement.name}`);
    this.planningWorkspace.eventFormDate.set(dueDate);
    this.planningWorkspace.eventFormStartTime.set('09:30');
    this.planningWorkspace.eventFormEndTime.set('10:00');
    this.planningWorkspace.eventFormCategory.set('Ödeme');
    this.planningWorkspace.eventFormNotes.set(`Cari: ${statement.name} | Tutar: ${amount.toLocaleString('tr-TR')} ₺`);
    this.planningWorkspace.isEventModalOpen.set(true);
  }
}
