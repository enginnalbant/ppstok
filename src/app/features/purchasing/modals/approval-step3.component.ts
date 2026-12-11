import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ApprovalStep3ControlsComponent } from './approval-step3-controls.component';
import { ApprovalStep3PreviewComponent } from './approval-step3-preview.component';

@Component({
  selector: 'app-approval-step3',
  imports: [ApprovalStep3ControlsComponent, ApprovalStep3PreviewComponent],
  templateUrl: './approval-step3.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ApprovalStep3Component {}
