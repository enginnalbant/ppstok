import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  filterCarilerByQuickTab,
  type CarilerQuickFilter
} from '../logic/cari-view-helpers.utils';
import { CariMovementsService } from '../services/cari-movements.service';
import { CariService } from '../services/cari.service';
import { CarilerTopComponent } from './cariler-top.component';

@Component({
  selector: 'app-cariler-tab',
  imports: [CurrencyPipe, MatIconModule, CarilerTopComponent],
  templateUrl: './cariler-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CarilerTabComponent {
  readonly Math = Math;
  readonly host = input<any>();
  readonly cari = inject(CariService);
  readonly movements = inject(CariMovementsService);

  readonly quickTab = signal<CarilerQuickFilter>('all');

  readonly statementMap = computed(() =>
    new Map(this.cari.allCariStatements().map(s => [s.id, s]))
  );

  readonly visibleCariler = computed(() =>
    filterCarilerByQuickTab(this.cari.filteredCariler(), this.cari.allCariStatements(), this.quickTab())
  );

  openBulkImport(): void {
    this.host()?.openBulkImportModal?.('cari');
  }

  onDeleteCari(id: string, event: Event): void {
    this.cari.deleteCari(id, event, deletedId => {
      const h = this.host();
      if (h?.selectedCariFilter && h.selectedCariFilter() === deletedId) {
        h.selectedCariFilter.set('ALL');
      }
    });
  }
}
