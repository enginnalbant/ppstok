import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { CariMovementsService } from '../services/cari-movements.service';

@Component({
  selector: 'app-cari-hareketleri-filters',
  imports: [CurrencyPipe, MatIconModule],
  templateUrl: './cari-hareketleri-filters.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariHareketleriFiltersComponent {
  readonly Math = Math;
  readonly store = inject(AppStoreService);
  readonly movements = inject(CariMovementsService);
}
