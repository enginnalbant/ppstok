import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { IntelligenceInsight } from '../../../../models';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';

@Component({
  selector: 'app-inv-overview-insights',
  imports: [MatIconModule],
  templateUrl: './inv-overview-insights.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvOverviewInsightsComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly showAllInsights = signal<boolean>(false);

  automateInsight(ins: IntelligenceInsight, event: Event): void {
    event.stopPropagation();
    if (ins.entityCode) {
      const part = this.dash.activeParts().find(p => p.productCode === ins.entityCode);
      if (part) {
        this.dash.openInspect(part.id);
        return;
      }
    }
    this.dash.drillToView(ins.targetView, ins.entityCode || '');
  }
}
