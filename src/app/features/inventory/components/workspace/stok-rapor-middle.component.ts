import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { buildSmoothSparklinePath } from '../../engines/overview-metrics.utils';
import {
  buildTopStockBarRows, buildWarehouseShareRows, computeConsumptionGaugeMeta, type ReportTemplateId
} from '../../engines/stock-report-view.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryService } from '../../services/inventory.service';

@Component({
  selector: 'app-stok-rapor-middle',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './stok-rapor-middle.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokRaporMiddleComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  readonly query = input<string>('');
  readonly activeTemplate = input<ReportTemplateId>('all');

  readonly topFiveBars = computed(() => buildTopStockBarRows(this.dash.partSummaries(), this.query()));
  readonly gauge = computed(() => computeConsumptionGaugeMeta(this.dash.analyticsReport(), this.dash.partSummaries()));
  readonly warehouseRows = computed(() => buildWarehouseShareRows(this.dash.warehouseUtilizations()));

  readonly outSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-8).map(p => p.outQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [1, 2, 1.5, 3, 2.2]);
  });

  readonly criticalRows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.dash.criticalSummaries();
    const filtered = q
      ? list.filter(s => s.productCode.toLowerCase().includes(q) || s.productName.toLowerCase().includes(q))
      : list;
    return filtered.slice(0, 5);
  });
}
