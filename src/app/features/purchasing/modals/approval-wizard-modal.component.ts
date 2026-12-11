import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ApprovalWizardService } from '../services/approval-wizard.service';
import { ApprovalStep1Component } from './approval-step1.component';
import { ApprovalStep2Component } from './approval-step2.component';
import { ApprovalStep3Component } from './approval-step3.component';
import { ApprovalStep4Component } from './approval-step4.component';

@Component({
  selector: 'app-approval-wizard-modal',
  imports: [
    MatIconModule,
    ApprovalStep1Component,
    ApprovalStep2Component,
    ApprovalStep3Component,
    ApprovalStep4Component
  ],
  templateUrl: './approval-wizard-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ApprovalWizardModalComponent {
  readonly approval = inject(ApprovalWizardService);
  readonly steps = [
    { num: 1, label: 'Teklif Matrisi' },
    { num: 2, label: 'Tasarruf & Grafik' },
    { num: 3, label: 'Dinamik Şablon' },
    { num: 4, label: 'Nihai Dağılım' }
  ];
}
