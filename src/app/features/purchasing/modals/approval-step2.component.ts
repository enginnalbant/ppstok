import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ApprovalWizardService } from '../services/approval-wizard.service';
import { PlannedOrdersService } from '../services/planned-orders.service';

@Component({
  selector: 'app-approval-step2',
  imports: [CommonModule, MatIconModule],
  templateUrl: './approval-step2.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ApprovalStep2Component {
  readonly approval = inject(ApprovalWizardService);
  readonly planned = inject(PlannedOrdersService);
}
