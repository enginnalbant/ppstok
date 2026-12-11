import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';
import { InventoryDashboardService, StockWizardService } from '../../inventory/inventory.barrel';
import { PlanningWorkspaceService } from '../../islerim/islerim.barrel';
import {
  SHELL_QUICK_NAV_ITEMS,
  resolveActiveQuickNavId,
  resolveShellPageMeta,
  type ShellQuickNavId
} from '../logic/shell-nav.utils';

@Component({
  selector: 'app-header-quick-bar',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './header-quick-bar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderQuickBarComponent {
  readonly ui = inject(AppUiService);
  readonly invDash = inject(InventoryDashboardService);
  readonly stockWizard = inject(StockWizardService);
  readonly planning = inject(PlanningWorkspaceService);

  readonly navItems = SHELL_QUICK_NAV_ITEMS;

  readonly activeQuickId = computed(() =>
    resolveActiveQuickNavId(this.ui.activeTab(), this.invDash.activeSubView())
  );

  readonly pageMeta = computed(() =>
    resolveShellPageMeta(this.ui.activeTab(), this.planning.islerimSubTab())
  );

  navigate(id: ShellQuickNavId): void {
    if (id === 'dashboard') {
      this.ui.activeTab.set('dashboard');
      return;
    }
    if (id === 'analysis') {
      this.ui.activeTab.set('stok_analiz');
      return;
    }
    if (id === 'wizard') {
      this.ui.activeTab.set('stok_sihirbazi');
      this.stockWizard.bulkStockWizardStep.set(1);
      return;
    }
    this.ui.activeTab.set('stoklar');
    this.invDash.setSubView(id);
  }
}
