import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../../core/state/app-ui.service';
import {
  buildMovementsReminders,
  type MovementsReminderFilter,
  type ReminderCard
} from '../../engines/inventory-ledger-view.utils';
import { detectRepeatedDiscrepancies } from '../../engines/ledger-engine.utils';
import { buildSmoothSparklinePath } from '../../engines/overview-metrics.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { StockMovementsService } from '../../services/stock-movements.service';

@Component({
  selector: 'app-inv-movements-top',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './inv-movements-top.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvMovementsTopComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly movements = inject(StockMovementsService);
  readonly ui = inject(AppUiService);
  readonly inQty = input<number>(0);
  readonly outQty = input<number>(0);
  readonly slipCount = input<number>(0);
  readonly ledgerCount = input<number>(0);

  readonly filter = signal<MovementsReminderFilter>('all');

  readonly discrepancies = computed(() => detectRepeatedDiscrepancies(this.dash.unifiedLedger(), 2));

  readonly allReminders = computed(() =>
    buildMovementsReminders(
      this.discrepancies(),
      this.dash.store.jobShipments(),
      this.dash.store.stokHareketleri()
    )
  );

  readonly counts = computed(() => {
    const all = this.allReminders();
    return {
      all: all.length,
      discrepancy: all.filter(r => r.kind === 'discrepancy').length,
      shipment: all.filter(r => r.kind === 'shipment').length,
      receipt: all.filter(r => r.kind === 'receipt').length
    };
  });

  readonly visibleReminders = computed(() => {
    const f = this.filter();
    const list = this.allReminders();
    return (f === 'all' ? list : list.filter(r => r.kind === f)).slice(0, 3);
  });

  readonly auditCompliancePct = computed(() => {
    const total = this.dash.store.stokKartlari().length || 1;
    const diff = this.discrepancies().length;
    return Math.max(0, Math.round(((total - diff) / total) * 100));
  });

  readonly moveSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-6).map(p => p.inQty + p.outQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [2, 5, 4, 7, 6], 68, 24);
  });
  readonly inSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-6).map(p => p.inQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [1, 4, 3, 6, 8], 68, 24);
  });
  readonly outSpark = computed(() => {
    const pts = this.dash.analyticsReport().movementTimeline.slice(-6).map(p => p.outQty);
    return buildSmoothSparklinePath(pts.length >= 2 ? pts : [1, 2, 1, 3, 2], 68, 24);
  });
  readonly auditSpark = computed(() => buildSmoothSparklinePath([94, 96, 95, 98, this.auditCompliancePct()], 68, 24));

  handleAction(card: ReminderCard): void {
    if (card.kind === 'shipment') {
      this.ui.activeTab.set('islerim');
      return;
    }
    if (card.receiptNo) {
      this.movements.openReceiptByNumber(card.receiptNo);
      return;
    }
    if (card.productCode) this.movements.stockMovementProductCodeFilter.set(card.productCode);
  }

  openAllAlerts(): void {
    this.dash.setSubView('receipts');
  }
}
