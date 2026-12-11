import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RequisitionsService } from '../services/requisitions.service';
import { RequisitionModalLeftComponent } from './requisition-modal-left.component';
import { RequisitionModalRightComponent } from './requisition-modal-right.component';

@Component({
  selector: 'app-requisition-modal',
  imports: [RequisitionModalLeftComponent, RequisitionModalRightComponent],
  templateUrl: './requisition-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RequisitionModalComponent {
  readonly reqs = inject(RequisitionsService);
}
