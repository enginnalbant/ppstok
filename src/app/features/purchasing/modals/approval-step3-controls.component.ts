import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ApprovalWizardService } from '../services/approval-wizard.service';

@Component({
  selector: 'app-approval-step3-controls',
  imports: [MatIconModule],
  templateUrl: './approval-step3-controls.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'lg:col-span-4 flex flex-col gap-6' }
})
export class ApprovalStep3ControlsComponent {
  readonly approval = inject(ApprovalWizardService);
}
