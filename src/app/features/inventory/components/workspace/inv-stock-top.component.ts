import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { buildStockQuickSummary } from '../../engines/inventory-ops-view.utils';
import { buildSmoothSparklinePath } from '../../engines/overview-metrics.utils';
import type { PartStockSummary } from '../../engines/stock-engine.utils';

@Component({
  selector: 'app-inv-stock-top',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './inv-stock-top.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvStockTopComponent {
  readonly summaries = input<PartStockSummary[]>([]);

  readonly stats = computed(() => buildStockQuickSummary(this.summaries()));

  readonly onHandSpark = computed(() => buildSmoothSparklinePath(this.summaries().slice(0, 8).map(s => s.onHand)));
  readonly availSpark = computed(() => buildSmoothSparklinePath(this.summaries().slice(0, 8).map(s => s.available)));
  readonly resSpark = computed(() => buildSmoothSparklinePath(this.summaries().slice(0, 8).map(s => s.reserved)));
  readonly incSpark = computed(() => buildSmoothSparklinePath(this.summaries().slice(0, 8).map(s => s.incoming)));
}
