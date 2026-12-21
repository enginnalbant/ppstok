import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/database/auth.service';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { CariService } from '../../cari/cari.barrel';
import { InventoryDashboardService, StockWizardService } from '../../inventory/inventory.barrel';
import { PlanningWorkspaceService } from '../../islerim/islerim.barrel';
import { LocalDbService } from '../../local-db/local-db.barrel';
import { OrderFormService } from '../../orders/orders.barrel';
import { ToolsService } from '../../tools/tools.barrel';
import { filterShellCommands, type ShellCommandItem } from '../logic/shell-nav.utils';
import { SidebarOtherMenusComponent } from './sidebar-other-menus.component';
import { SidebarSatinalmaMenuComponent } from './sidebar-satinalma-menu.component';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [MatIconModule, SidebarSatinalmaMenuComponent, SidebarOtherMenusComponent],
  templateUrl: './app-sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class AppSidebarComponent {
  readonly auth = inject(AuthService);
  readonly ui = inject(AppUiService);
  readonly store = inject(AppStoreService);
  readonly orderForm = inject(OrderFormService);
  readonly cari = inject(CariService);
  readonly localDb = inject(LocalDbService);
  private readonly invDash = inject(InventoryDashboardService);
  private readonly stockWizard = inject(StockWizardService);
  private readonly planning = inject(PlanningWorkspaceService);
  private readonly tools = inject(ToolsService);

  readonly sidebarQuery = signal<string>('');

  readonly quickResults = computed(() => {
    const q = this.sidebarQuery().trim();
    if (!q) return [];
    return filterShellCommands(q, this.store.stokKartlari(), this.store.cariler(), this.store.siparisler());
  });

  selectCommand(item: ShellCommandItem): void {
    this.ui.activeTab.set(item.tab);
    if (item.invSubView) this.invDash.setSubView(item.invSubView);
    if (item.tab === 'stok_sihirbazi') this.stockWizard.bulkStockWizardStep.set(1);
    if (item.tab === 'islerim' && item.subTab) this.planning.islerimSubTab.set(item.subTab as any);
    if (item.tab === 'araclar' && item.subTab) this.tools.toolsSubTab.set(item.subTab as any);
    this.sidebarQuery.set('');
    this.ui.isMobileMenuOpen.set(false);
  }

  toggleCollapse(): void {
    this.ui.isSidebarCollapsed.update(v => !v);
  }
}
