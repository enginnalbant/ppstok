import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StockMovementsService } from '../services/stock-movements.service';
import { StockMovementsPopupTableComponent } from './stock-movements-popup-table.component';

@Component({
  selector: 'app-stock-movements-popup-modal',
  imports: [MatIconModule, StockMovementsPopupTableComponent],
  templateUrl: './stock-movements-popup-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockMovementsPopupModalComponent {
  readonly movements = inject(StockMovementsService);
}
