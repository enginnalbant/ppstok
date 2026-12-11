import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { CariMovementsService } from '../services/cari-movements.service';

@Component({
  selector: 'app-cari-hareketleri-trends',
  imports: [CurrencyPipe],
  templateUrl: './cari-hareketleri-trends.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariHareketleriTrendsComponent {
  readonly movements = inject(CariMovementsService);
}
