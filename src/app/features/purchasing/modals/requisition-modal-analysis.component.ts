import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-requisition-modal-analysis',
  imports: [MatIconModule],
  templateUrl: './requisition-modal-analysis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RequisitionModalAnalysisComponent {
  readonly reqs = inject(RequisitionsService);
}
