import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlannedOrdersService } from '../services/planned-orders.service';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-requisition-critical-modal',
  imports: [CommonModule, MatIconModule],
  templateUrl: './requisition-critical-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RequisitionCriticalModalComponent {
  readonly reqs = inject(RequisitionsService);
  readonly planned = inject(PlannedOrdersService);

  readonly criticalList = computed(() =>
    this.reqs.filteredRequisitions().filter(
      r => r.status === 'Beklemede' && (r.urgency === 'Kritik' || r.urgency === 'Yüksek')
    )
  );
}
