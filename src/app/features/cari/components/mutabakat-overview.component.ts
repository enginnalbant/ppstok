import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { buildCariSparklinePath } from '../logic/cari-view-helpers.utils';
import { CariService } from '../services/cari.service';
import { MutabakatService } from '../services/mutabakat.service';

@Component({
  selector: 'app-mutabakat-overview',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './mutabakat-overview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MutabakatOverviewComponent {
  readonly cari = inject(CariService);
  readonly mutabakat = inject(MutabakatService);

  readonly overdueCariCount = computed(() =>
    this.mutabakat.cariStatements().filter(s => s.dueCount > 0).length
  );

  readonly totalDueItems = computed(() =>
    this.mutabakat.cariStatements().reduce((sum, s) => sum + s.dueCount, 0)
  );

  readonly balSpark = computed(() => buildCariSparklinePath(this.mutabakat.cariStatements().slice(0, 8).map(s => Math.abs(s.totalBalance))));
  readonly moveSpark = computed(() => buildCariSparklinePath(this.mutabakat.cariStatements().slice(0, 8).map(s => s.movements.length)));
  readonly dueSpark = computed(() => buildCariSparklinePath(this.mutabakat.cariStatements().slice(0, 8).map(s => s.dueCount)));
  readonly ordSpark = computed(() => buildCariSparklinePath(this.mutabakat.cariStatements().slice(0, 8).map(s => s.openOrders.length)));
}
