import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { buildCariSparklinePath } from '../logic/cari-view-helpers.utils';
import { CariMovementsService } from '../services/cari-movements.service';
import { CariService } from '../services/cari.service';

@Component({
  selector: 'app-cari-analiz-stats',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './cari-analiz-stats.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariAnalizStatsComponent {
  readonly cari = inject(CariService);
  readonly movements = inject(CariMovementsService);

  readonly otifSpark = computed(() => buildCariSparklinePath(this.cari.vendorKpis().slice(0, 8).map(v => v.otifScore)));
  readonly delaySpark = computed(() => buildCariSparklinePath(this.cari.vendorKpis().slice(0, 8).map(v => v.avgDelay)));
  readonly spendSpark = computed(() => buildCariSparklinePath(this.cari.vendorKpis().slice(0, 8).map(v => v.totalSpend)));
  readonly ordSpark = computed(() => buildCariSparklinePath(this.cari.vendorKpis().slice(0, 8).map(v => v.orderCount)));
}
