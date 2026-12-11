import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { buildCariSparklinePath } from '../logic/cari-view-helpers.utils';
import { CariMovementsService } from '../services/cari-movements.service';

@Component({
  selector: 'app-cari-hareketleri-kpis',
  imports: [CurrencyPipe, MatIconModule],
  templateUrl: './cari-hareketleri-kpis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariHareketleriKpisComponent {
  readonly Math = Math;
  readonly movements = inject(CariMovementsService);

  readonly netSpark = computed(() =>
    buildCariSparklinePath(this.movements.cariTrendAnalysis().map(t => t.credit - t.debit))
  );
  readonly creditSpark = computed(() =>
    buildCariSparklinePath(this.movements.cariTrendAnalysis().map(t => t.credit))
  );
  readonly debitSpark = computed(() =>
    buildCariSparklinePath(this.movements.cariTrendAnalysis().map(t => t.debit))
  );
  readonly countSpark = computed(() =>
    buildCariSparklinePath(this.movements.filteredCariActivities().slice(0, 8).reverse().map(m => m.credit || m.debit))
  );
}
