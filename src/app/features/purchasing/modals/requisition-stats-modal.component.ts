import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-requisition-stats-modal',
  imports: [CommonModule, MatIconModule],
  templateUrl: './requisition-stats-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RequisitionStatsModalComponent {
  readonly reqs = inject(RequisitionsService);
}
