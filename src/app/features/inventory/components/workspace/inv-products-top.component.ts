import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../../core/state/app-ui.service';
import {
  buildProductsReminders,
  type ProductsReminderFilter,
  type ReminderCard
} from '../../engines/inventory-ledger-view.utils';
import { buildSmoothSparklinePath, formatCompactTry } from '../../engines/overview-metrics.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { StockMovementsService } from '../../services/stock-movements.service';

@Component({
  selector: 'app-inv-products-top',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './inv-products-top.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvProductsTopComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly movements = inject(StockMovementsService);
  readonly ui = inject(AppUiService);
  readonly totalIn = input<number>(0);
  readonly totalOut = input<number>(0);
  readonly totalMovements = input<number>(0);

  readonly filter = signal<ProductsReminderFilter>('all');

  readonly allReminders = computed(() =>
    buildProductsReminders(
      this.dash.partSummaries(),
      this.dash.store.stokKartlari(),
      this.dash.store.stokHareketleri()
    )
  );

  readonly counts = computed(() => {
    const all = this.allReminders();
    return {
      all: all.length,
      critical: all.filter(r => r.kind === 'critical').length,
      out: all.filter(r => r.kind === 'out').length,
      movement: all.filter(r => r.kind === 'movement').length
    };
  });

  readonly visibleReminders = computed(() => {
    const f = this.filter();
    const list = this.allReminders();
    return (f === 'all' ? list : list.filter(r => r.kind === f)).slice(0, 3);
  });

  readonly formattedValue = computed(() => formatCompactTry(this.dash.kpiOverview().totalValue));

  readonly skuSpark = computed(() => buildSmoothSparklinePath([this.dash.kpiOverview().totalSkus * 0.85, this.dash.kpiOverview().totalSkus * 0.92, this.dash.kpiOverview().totalSkus], 64, 24));
  readonly availSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-6).map(p => Math.max(0, p.netQty + 10));
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [8, 12, 10, 15, 18], 64, 24);
  });
  readonly inSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-6).map(p => p.inQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [1, 4, 3, 6, 8], 64, 24);
  });
  readonly outSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-6).map(p => p.outQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [1, 2, 1, 3, 2], 64, 24);
  });
  readonly critSpark = computed(() => {
    const crits = this.dash.criticalSummaries().slice(0, 6).map(c => Math.max(0, c.safetyStock - c.available));
    const unique = new Set(crits).size;
    if (crits.length >= 2 && unique > 1) return buildSmoothSparklinePath(crits, 64, 24);
    const kpi = this.dash.kpiOverview();
    return buildSmoothSparklinePath([Math.max(1, kpi.lowStockCount), Math.max(1, kpi.criticalCount * 0.6), Math.max(1, kpi.outOfStockCount)], 64, 24);
  });

  handleReminderAction(card: ReminderCard): void {
    if (card.kind === 'out') {
      this.ui.activeTab.set('planlama');
      return;
    }
    if (card.kind === 'critical' && card.partId) {
      const part = this.dash.store.stokKartlari().find(p => p.id === card.partId);
      this.movements.openStokHareketiModal('Giriş', part);
      return;
    }
    if (card.receiptNo) {
      this.movements.openReceiptByNumber(card.receiptNo);
      return;
    }
    if (card.partId) this.dash.openInspect(card.partId);
  }

  openAllAlerts(): void {
    this.ui.activeTab.set('stok_analiz');
  }
}
