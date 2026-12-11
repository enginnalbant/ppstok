import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AppUiService } from '../../../core/state/app-ui.service';
import { DashboardDetailModalComponent } from '../modals/dashboard-detail-modal.component';
import { DashboardChartsComponent } from './dashboard-charts.component';
import { DashboardOverdueBannerComponent } from './dashboard-overdue-banner.component';
import { DashboardShortcutsComponent } from './dashboard-shortcuts.component';
import { DashboardTablesComponent } from './dashboard-tables.component';

@Component({
  selector: 'app-dashboard-tab',
  standalone: true,
  imports: [
    DashboardOverdueBannerComponent,
    DashboardShortcutsComponent,
    DashboardChartsComponent,
    DashboardTablesComponent,
    DashboardDetailModalComponent
  ],
  templateUrl: './dashboard-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DashboardTabComponent {
  readonly ui = inject(AppUiService);
}
