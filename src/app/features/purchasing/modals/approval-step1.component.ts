import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ApprovalWizardService } from '../services/approval-wizard.service';

@Component({
  selector: 'app-approval-step1',
  imports: [CommonModule, MatIconModule],
  templateUrl: './approval-step1.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ApprovalStep1Component {
  readonly approval = inject(ApprovalWizardService);
}
