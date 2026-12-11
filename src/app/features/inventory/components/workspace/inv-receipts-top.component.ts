import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { StockReceipt } from '../../../../models';
import { buildReceiptsReminders, buildReceiptsSummary, type OpsAlertCard, type ReceiptAlertFilter } from '../../engines/inventory-ops-view.utils';
import { buildSmoothSparklinePath } from '../../engines/overview-metrics.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { StockMovementsService } from '../../services/stock-movements.service';

@Component({
  selector: 'app-inv-receipts-top',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './inv-receipts-top.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvReceiptsTopComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly movements = inject(StockMovementsService);

  readonly receipts = input<StockReceipt[]>([]);
  readonly filter = signal<ReceiptAlertFilter>('all');

  readonly summary = computed(() => buildReceiptsSummary(this.receipts()));
  readonly allCards = computed(() => buildReceiptsReminders(this.movements.receiptsFeed()));

  readonly counts = computed(() => {
    const list = this.allCards();
    return {
      all: list.length,
      reversed: list.filter(c => c.kind === 'reversed').length,
      multi: list.filter(c => c.kind === 'multi').length,
      recent: list.filter(c => c.kind === 'recent').length
    };
  });

  readonly visibleCards = computed(() => {
    const f = this.filter();
    const list = this.allCards();
    return (f === 'all' ? list : list.filter(c => c.kind === f)).slice(0, 3);
  });

  readonly activeRatioPct = computed(() => {
    const s = this.summary();
    if (s.totalReceipts === 0) return 100;
    return Math.round(((s.totalReceipts - s.reversedCount) / s.totalReceipts) * 100);
  });

  readonly totalSpark = computed(() => buildSmoothSparklinePath(this.summary().qtySeries));
  readonly inSpark = computed(() => buildSmoothSparklinePath(this.summary().inSeries));
  readonly outSpark = computed(() => buildSmoothSparklinePath(this.summary().outSeries));
  readonly itemSpark = computed(() => buildSmoothSparklinePath(this.summary().itemSeries));

  openReceipt(card: OpsAlertCard): void {
    const found = this.movements.receiptsFeed().find(r => r.id === card.targetId);
    if (found) this.movements.inspectedReceipt.set(found);
  }
}
