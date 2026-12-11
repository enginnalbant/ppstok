import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RequisitionsService } from '../services/requisitions.service';
import { RequisitionModalAnalysisComponent } from './requisition-modal-analysis.component';

@Component({
  selector: 'app-requisition-modal-right',
  imports: [ReactiveFormsModule, MatIconModule, RequisitionModalAnalysisComponent],
  templateUrl: './requisition-modal-right.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'w-full md:w-1/2 flex flex-col bg-white' }
})
export class RequisitionModalRightComponent {
  readonly reqs = inject(RequisitionsService);
}
