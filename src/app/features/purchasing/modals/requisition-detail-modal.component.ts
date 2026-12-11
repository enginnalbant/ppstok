import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlannedOrdersService } from '../services/planned-orders.service';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-requisition-detail-modal',
  imports: [CommonModule, MatIconModule],
  templateUrl: './requisition-detail-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RequisitionDetailModalComponent {
  readonly reqs = inject(RequisitionsService);
  readonly planned = inject(PlannedOrdersService);
}
