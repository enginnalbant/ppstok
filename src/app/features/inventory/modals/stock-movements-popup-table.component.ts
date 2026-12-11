import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { StokHareketi } from '../../../models';

@Component({
  selector: 'app-stock-movements-popup-table',
  templateUrl: './stock-movements-popup-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockMovementsPopupTableComponent {
  readonly movements = input.required<StokHareketi[]>();
  readonly unit = input<string>('Adet');
}
