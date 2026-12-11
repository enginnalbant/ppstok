import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { buildCarilerAlertCards, buildCariSparklinePath } from '../logic/cari-view-helpers.utils';
import { CariMovementsService } from '../services/cari-movements.service';
import { CariService } from '../services/cari.service';

@Component({
  selector: 'app-cari-bakiye-top',
  imports: [CurrencyPipe, DecimalPipe, MatIconModule],
  templateUrl: './cari-bakiye-top.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariBakiyeTopComponent {
  readonly store = inject(AppStoreService);
  readonly cari = inject(CariService);
  readonly movements = inject(CariMovementsService);

  readonly alerts = computed(() =>
    buildCarilerAlertCards(this.store.cariler(), this.cari.cariStatements())
      .filter(a => a.kind === 'overdue' || a.kind === 'risky')
      .slice(0, 3)
  );

  readonly riskyCount = computed(() =>
    this.cari.cariStatements().filter(s => s.totalBalance > 50000 || s.overdueAmount > 0).length
  );

  readonly safeCount = computed(() =>
    this.cari.cariStatements().filter(s => s.totalBalance <= 0 && s.overdueAmount <= 0).length
  );

  readonly balSpark = computed(() => buildCariSparklinePath(this.cari.cariStatements().slice(0, 8).map(s => Math.max(0, s.totalBalance))));
  readonly overSpark = computed(() => buildCariSparklinePath(this.cari.cariStatements().slice(0, 8).map(s => s.overdueAmount)));
  readonly ordSpark = computed(() => buildCariSparklinePath(this.cari.cariStatements().slice(0, 8).map(s => s.openOrders.length)));
  readonly dueSpark = computed(() => buildCariSparklinePath(this.cari.cariStatements().slice(0, 8).map(s => s.dueCount)));
}
