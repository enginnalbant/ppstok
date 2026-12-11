import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { buildWarehouseAlerts, buildWarehouseOverviewMetrics, type OpsAlertCard } from '../../engines/inventory-ops-view.utils';
import { buildSmoothSparklinePath } from '../../engines/overview-metrics.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';

@Component({
  selector: 'app-inv-warehouses-top',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './inv-warehouses-top.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvWarehousesTopComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly alertFilter = signal<'all' | 'capacity' | 'idle'>('all');

  readonly metrics = computed(() => buildWarehouseOverviewMetrics(this.dash.warehouseUtilizations()));
  readonly allAlerts = computed(() => buildWarehouseAlerts(this.dash.warehouseUtilizations()));

  readonly counts = computed(() => {
    const list = this.allAlerts();
    return {
      all: list.length,
      capacity: list.filter(a => a.kind === 'capacity').length,
      idle: list.filter(a => a.kind === 'idle').length
    };
  });

  readonly visibleAlerts = computed(() => {
    const f = this.alertFilter();
    const list = this.allAlerts();
    return (f === 'all' ? list : list.filter(a => a.kind === f)).slice(0, 3);
  });

  readonly locSpark = computed(() => buildSmoothSparklinePath(this.dash.warehouseUtilizations().map(u => u.locationCount)));
  readonly utilSpark = computed(() => buildSmoothSparklinePath(this.dash.warehouseUtilizations().map(u => u.utilizationPct)));
  readonly valSpark = computed(() => buildSmoothSparklinePath(this.dash.warehouseUtilizations().map(u => u.totalValue)));
  readonly qtySpark = computed(() => buildSmoothSparklinePath(this.dash.warehouseUtilizations().map(u => u.totalQty)));

  focusWarehouse(card: OpsAlertCard): void {
    this.dash.selectedWarehouseId.set(card.targetId);
  }
}
