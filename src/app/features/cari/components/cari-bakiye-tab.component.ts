import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  buildCariBalanceExportCsv,
  filterStatementsByRisk,
  type CariRiskFilter
} from '../logic/cari-view-helpers.utils';
import { CariMovementsService } from '../services/cari-movements.service';
import { CariService } from '../services/cari.service';
import { MutabakatService } from '../services/mutabakat.service';
import { CariBakiyeTopComponent } from './cari-bakiye-top.component';

@Component({
  selector: 'app-cari-bakiye-tab',
  imports: [CurrencyPipe, MatIconModule, CariBakiyeTopComponent],
  templateUrl: './cari-bakiye-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariBakiyeTabComponent {
  readonly Math = Math;
  readonly cari = inject(CariService);
  readonly movements = inject(CariMovementsService);
  readonly mutabakat = inject(MutabakatService);

  readonly riskFilter = signal<CariRiskFilter>('all');

  readonly visibleStatements = computed(() =>
    filterStatementsByRisk(this.cari.cariStatements(), this.riskFilter())
  );

  exportCsv(): void {
    const csv = buildCariBalanceExportCsv(this.visibleStatements());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cari-bakiye-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
