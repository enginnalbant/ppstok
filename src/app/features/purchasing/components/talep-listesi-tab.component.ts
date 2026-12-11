import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlannedOrdersService } from '../services/planned-orders.service';
import { RequisitionsService } from '../services/requisitions.service';
import { TalepControlsComponent } from './talep-controls.component';
import { TalepKpiCardsComponent } from './talep-kpi-cards.component';
import { TalepTableComponent } from './talep-table.component';

@Component({
  selector: 'app-talep-listesi-tab',
  imports: [CommonModule, MatIconModule, TalepKpiCardsComponent, TalepControlsComponent, TalepTableComponent],
  templateUrl: './talep-listesi-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TalepListesiTabComponent {
  readonly reqs = inject(RequisitionsService);
  readonly planned = inject(PlannedOrdersService);
}
