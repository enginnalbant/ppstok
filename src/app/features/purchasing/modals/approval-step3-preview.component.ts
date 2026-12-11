import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';
import { ApprovalWizardService } from '../services/approval-wizard.service';

@Component({
  selector: 'app-approval-step3-preview',
  imports: [CommonModule, MatIconModule],
  templateUrl: './approval-step3-preview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'lg:col-span-8' }
})
export class ApprovalStep3PreviewComponent {
  readonly approval = inject(ApprovalWizardService);
  readonly ui = inject(AppUiService);
}
