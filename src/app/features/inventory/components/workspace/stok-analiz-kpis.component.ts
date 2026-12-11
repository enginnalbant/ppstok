import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../../core/state/app-ui.service';
import { buildSmoothSparklinePath, computeHealthSharePct } from '../../engines/overview-metrics.utils';
import { computeOptimizationSavingsLabel, computeTurnoverMultiplier } from '../../engines/stock-analysis-view.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryService } from '../../services/inventory.service';

@Component({
  selector: 'app-stok-analiz-kpis',
  imports: [MatIconModule],
  templateUrl: './stok-analiz-kpis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokAnalizKpisComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  private readonly ui = inject(AppUiService);

  readonly healthPct = computed(() => computeHealthSharePct(this.dash.healthDistribution()));

  readonly savingsLabel = computed(() =>
    computeOptimizationSavingsLabel(this.inv.store.invDb.purchaseQuotations(), this.dash.partSummaries())
  );

  readonly turnoverLabel = computed(() => {
    const outSum = this.dash.analyticsReport().movementTimeline.reduce((s, d) => s + d.outQty, 0);
    return computeTurnoverMultiplier(outSum, this.dash.kpiOverview().totalUnits, this.dash.reportRangeDays());
  });

  readonly forecastSpark = computed(() => {
    const pts = this.inv.stockAnalysisTrend().map(t => t.quantity);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [4, 5, 6, 7, 8]);
  });

  readonly riskSpark = computed(() => {
    const pts = this.dash.criticalSummaries().slice(0, 6).map(c => Math.max(1, c.safetyStock - c.available));
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [1, 2, 1.3, 2.6, 2.2]);
  });

  readonly savingsSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-7).map(p => p.inQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [2, 2.5, 3, 2.8, 3.6]);
  });

  readonly ropSpark = computed(() => {
    const pts = this.dash.purchaseRequirements().slice(0, 6).map(r => r.recommendedOrderQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [2, 3, 2.4, 3.8, 4.1]);
  });

  readonly turnoverSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-7).map(p => p.outQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [3, 4, 3.5, 4.5, 5]);
  });

  openPlanlama(): void {
    this.ui.activeTab.set('planlama');
  }
}
