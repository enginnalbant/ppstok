import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../../core/state/app-ui.service';
import { buildSmoothSparklinePath, formatCompactTry } from '../../engines/overview-metrics.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryService } from '../../services/inventory.service';

@Component({
  selector: 'app-stok-rapor-kpis',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './stok-rapor-kpis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokRaporKpisComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  private readonly ui = inject(AppUiService);

  readonly formattedValue = computed(() =>
    formatCompactTry(Math.max(this.inv.stockReportStats().totalInventoryValue, this.dash.kpiOverview().totalValue))
  );

  readonly deadStockValueFormatted = computed(() =>
    formatCompactTry(this.dash.analyticsReport().slowMovingParts.reduce((s, x) => s + x.value, 0))
  );

  readonly rangeLabel = computed(() => {
    const d = this.inv.stockReportRangeDays();
    return d === 0 ? 'Tüm Zamanlar' : `Son ${d} gün`;
  });

  readonly valueSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-8).map(p => p.inQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [2, 3, 2.5, 4, 4.8]);
  });

  readonly activeSpark = computed(() => {
    const cats = this.dash.analyticsReport().categoryDistribution.slice(0, 6).map(c => c.skuCount);
    return buildSmoothSparklinePath(cats.length >= 2 ? cats : [1, 2, 1.5, 2.2, 2.4]);
  });

  readonly criticalSpark = computed(() => {
    const crits = this.dash.criticalSummaries().slice(0, 6).map(c => Math.max(0, c.safetyStock - c.available));
    return buildSmoothSparklinePath(crits.length >= 2 ? crits : [1, 2, 1.4, 2.5, 2.8]);
  });

  readonly deadSpark = computed(() => {
    const slow = this.dash.analyticsReport().slowMovingParts.slice(0, 6).map(s => s.onHand);
    return buildSmoothSparklinePath(slow.length >= 2 ? slow : [1, 1.6, 1.2, 2.1, 1.9]);
  });

  openPlanlama(): void {
    this.ui.activeTab.set('planlama');
  }
}
