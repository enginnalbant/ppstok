import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../../core/state/app-store.service';
import { AppUiService } from '../../../../core/state/app-ui.service';
import { buildSmoothSparklinePath, formatCompactTry } from '../../engines/overview-metrics.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryEngineService } from '../../services/inventory-engine.service';

@Component({
  selector: 'app-inv-overview-kpis',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './inv-overview-kpis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvOverviewKpisComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly engine = inject(InventoryEngineService);
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);

  readonly formattedValue = computed(() => formatCompactTry(this.dash.kpiOverview().totalValue));

  readonly openOrderCount = computed(() =>
    this.store.siparisler().filter(o => !o.cancelled && !o.isClosed).length
  );

  readonly valueSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-8).map(p => p.inQty - p.outQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [1, 2, 1.8, 2.6, 3.1]);
  });

  readonly criticalSpark = computed(() => {
    const crits = this.dash.criticalSummaries().slice(0, 6).map(c => Math.max(0, c.safetyStock - c.available));
    return buildSmoothSparklinePath(crits.length >= 2 ? crits : [3, 2, 2.5, 1.8, 1.2]);
  });

  readonly incomingSpark = computed(() => {
    const items = this.dash.incomingDeliveries().slice(0, 6).map(i => i.remainingQty);
    return buildSmoothSparklinePath(items.length >= 2 ? items : [1, 1.4, 1.2, 2.1, 2.4]);
  });

  readonly whSpark = computed(() => {
    const utils = this.dash.warehouseUtilizations().map(w => w.utilizationPct);
    return buildSmoothSparklinePath(utils.length >= 2 ? utils : [30, 42, 38, 48, this.dash.kpiOverview().avgWarehouseUtilPct]);
  });

  readonly orderSpark = computed(() => {
    const reqs = this.dash.purchaseRequirements().slice(0, 6).map(r => r.recommendedOrderQty);
    return buildSmoothSparklinePath(reqs.length >= 2 ? reqs : [1, 1.6, 1.5, 2.3, 2.8]);
  });

  drillCriticalProducts(): void {
    this.dash.selectedStatusFilter.set('critical');
    this.dash.drillToView('products');
  }

  openOrdersModule(): void {
    this.ui.activeTab.set('siparisler');
  }
}
