import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryEngineService } from '../../services/inventory-engine.service';
import { InvOverviewChartsComponent } from './inv-overview-charts.component';
import { InvOverviewInsightsComponent } from './inv-overview-insights.component';
import { InvOverviewKpisComponent } from './inv-overview-kpis.component';
import { InvOverviewPanelsComponent } from './inv-overview-panels.component';

@Component({
  selector: 'app-inv-overview-view',
  imports: [
    MatIconModule,
    InvOverviewKpisComponent,
    InvOverviewChartsComponent,
    InvOverviewInsightsComponent,
    InvOverviewPanelsComponent
  ],
  templateUrl: './inv-overview-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvOverviewViewComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly engine = inject(InventoryEngineService);

  isWidgetVisible(id: string): boolean {
    return this.dash.visibleWidgets().some(w => w.id === id);
  }
}
