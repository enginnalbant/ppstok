import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import {
  buildCarilerAlertCards,
  buildCariSparklinePath,
  type CariAlertCard
} from '../logic/cari-view-helpers.utils';
import { CariMovementsService } from '../services/cari-movements.service';
import { CariService } from '../services/cari.service';

@Component({
  selector: 'app-cariler-top',
  imports: [CurrencyPipe, DecimalPipe, MatIconModule],
  templateUrl: './cariler-top.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CarilerTopComponent {
  readonly store = inject(AppStoreService);
  readonly cari = inject(CariService);
  readonly movements = inject(CariMovementsService);

  readonly filter = signal<'all' | 'overdue' | 'risky' | 'missing'>('all');

  readonly allAlerts = computed(() =>
    buildCarilerAlertCards(this.store.cariler(), this.cari.allCariStatements())
  );

  readonly counts = computed(() => {
    const list = this.allAlerts();
    return {
      all: list.length,
      overdue: list.filter(a => a.kind === 'overdue').length,
      risky: list.filter(a => a.kind === 'risky').length,
      missing: list.filter(a => a.kind === 'missing').length
    };
  });

  readonly visibleAlerts = computed(() => {
    const f = this.filter();
    const list = this.allAlerts();
    return (f === 'all' ? list : list.filter(a => a.kind === f)).slice(0, 3);
  });

  readonly activeBalanceCount = computed(() =>
    this.cari.allCariStatements().filter(s => Math.abs(s.totalBalance) > 0.01).length
  );

  readonly totalOpenOrders = computed(() =>
    this.cari.allCariStatements().reduce((sum, s) => sum + s.openOrders.length, 0)
  );

  readonly completeInfoCount = computed(() =>
    this.store.cariler().filter(c => Boolean(c.taxNo?.trim() && c.phone?.trim())).length
  );

  readonly countSpark = computed(() => buildCariSparklinePath(this.cari.allCariStatements().slice(0, 8).map(s => s.allOrders.length)));
  readonly balSpark = computed(() => buildCariSparklinePath(this.cari.allCariStatements().slice(0, 8).map(s => Math.max(0, s.totalBalance))));
  readonly overSpark = computed(() => buildCariSparklinePath(this.cari.allCariStatements().slice(0, 8).map(s => s.overdueAmount)));
  readonly openSpark = computed(() => buildCariSparklinePath(this.cari.allCariStatements().slice(0, 8).map(s => s.openOrders.length)));

  handleAlert(card: CariAlertCard): void {
    if (card.kind === 'missing') {
      const target = this.store.cariler().find(c => c.id === card.cariId);
      if (target) this.cari.openEditCariModal(target);
      return;
    }
    this.movements.viewCariMovementsById(card.cariId);
  }
}
