import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { buildCariMovementsExportCsv } from '../logic/cari-view-helpers.utils';
import { CariMovementsService } from '../services/cari-movements.service';
import { CariHareketleriFiltersComponent } from './cari-hareketleri-filters.component';
import { CariHareketleriKpisComponent } from './cari-hareketleri-kpis.component';
import { CariHareketleriTableComponent } from './cari-hareketleri-table.component';
import { CariHareketleriTrendsComponent } from './cari-hareketleri-trends.component';

@Component({
  selector: 'app-cari-hareketleri-tab',
  imports: [
    MatIconModule,
    CariHareketleriKpisComponent,
    CariHareketleriTrendsComponent,
    CariHareketleriFiltersComponent,
    CariHareketleriTableComponent
  ],
  templateUrl: './cari-hareketleri-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariHareketleriTabComponent {
  readonly host = input<any>();
  readonly store = inject(AppStoreService);
  readonly movements = inject(CariMovementsService);

  exportCsv(): void {
    const nameMap = new Map(this.store.cariler().map(c => [c.id, c.name]));
    const csv = buildCariMovementsExportCsv(this.movements.filteredCariActivities(), nameMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cari-hareketleri-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
