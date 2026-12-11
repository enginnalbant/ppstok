import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlannedOrdersService } from '../services/planned-orders.service';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-talep-table',
  imports: [CommonModule, MatIconModule],
  templateUrl: './talep-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TalepTableComponent {
  readonly reqs = inject(RequisitionsService);
  readonly planned = inject(PlannedOrdersService);
}
