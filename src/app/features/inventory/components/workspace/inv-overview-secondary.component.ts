import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AppUiService, type AppTab } from '../../../../core/state/app-ui.service';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';

@Component({
  selector: 'app-inv-overview-secondary',
  imports: [DecimalPipe],
  templateUrl: './inv-overview-secondary.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvOverviewSecondaryComponent {
  readonly dash = inject(InventoryDashboardService);
  private readonly ui = inject(AppUiService);

  isWidgetVisible(id: string): boolean {
    return this.dash.visibleWidgets().some(w => w.id === id);
  }

  openModule(tab: AppTab): void {
    this.ui.activeTab.set(tab);
  }
}
