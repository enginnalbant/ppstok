import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { InventoryDashboardService } from '../../inventory/inventory.barrel';
import { buildSparklinePath, computeMonthlyDeltaPercent } from '../logic/dashboard-analytics-view.utils';
import { DashboardService } from '../services/dashboard.service';

@Component({
  selector: 'app-dashboard-kpi-strip',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './dashboard-kpi-strip.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class DashboardKpiStripComponent {
  readonly dashboard = inject(DashboardService);
  readonly store = inject(AppStoreService);
  readonly invDash = inject(InventoryDashboardService);

  readonly spendDeltaPercent = computed(() =>
    computeMonthlyDeltaPercent(this.dashboard.monthlyTrends())
  );

  readonly spendSparkline = computed(() =>
    buildSparklinePath(this.dashboard.monthlyTrends().map(t => t.total))
  );

  readonly fulfillmentSparkline = computed(() => {
    const ratio = this.dashboard.dashboardStats().fulfillmentRatio;
    return buildSparklinePath([Math.max(0, ratio - 6), Math.max(0, ratio - 3), ratio, ratio]);
  });

  readonly inventorySparkline = computed(() => {
    const crit = this.store.kritikStoklarList().length;
    return buildSparklinePath([Math.max(0, crit - 2), Math.max(0, crit - 1), crit, crit]);
  });

  readonly urgentSparkline = computed(() => {
    const total =
      this.dashboard.acikTaleplerList().length + this.dashboard.onayBekleyenSiparislerList().length;
    return buildSparklinePath([Math.max(0, total - 3), Math.max(0, total - 1), total, total]);
  });
}
