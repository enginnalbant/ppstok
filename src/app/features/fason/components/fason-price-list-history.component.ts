import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { CariFasonFiyatHistory } from '../../../models';

@Component({
  selector: 'app-fason-price-list-history',
  imports: [DecimalPipe],
  templateUrl: './fason-price-list-history.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FasonPriceListHistoryComponent {
  readonly history = input<CariFasonFiyatHistory[] | undefined>([]);
}
