import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import type { StokHareketi } from '../../../models';
import { getMovementTypeTone } from '../engines/inventory-view-helpers.utils';
import { StockMovementsService } from '../services/stock-movements.service';

@Component({
  selector: 'app-stok-hareketleri-table',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './stok-hareketleri-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokHareketleriTableComponent {
  readonly store = inject(AppStoreService);
  readonly movements = inject(StockMovementsService);
  readonly showBalance = input<boolean>(true);
  readonly showNotes = input<boolean>(true);

  tone(type: StokHareketi['type']) {
    return getMovementTypeTone(type);
  }
}
