import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { ApprovalWizardService } from '../services/approval-wizard.service';
import { PlannedOrdersService } from '../services/planned-orders.service';

@Component({
  selector: 'app-planlama-approval-columns',
  imports: [CommonModule, MatIconModule],
  templateUrl: './planlama-approval-columns.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlanlamaApprovalColumnsComponent {
  readonly store = inject(AppStoreService);
  readonly planned = inject(PlannedOrdersService);
  readonly approval = inject(ApprovalWizardService);

  readonly pendingApprovalOrders = computed(() =>
    this.store.plannedOrders().filter(p => p.stage === 'Onay Bekliyor')
  );
  readonly approvedOrders = computed(() =>
    this.store.plannedOrders().filter(p => p.stage === 'Onaylandı')
  );
}
