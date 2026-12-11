import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FasonService } from '../services/fason.service';
import { SubcontractingModalLeftComponent } from './subcontracting-modal-left.component';
import { SubcontractingModalRightComponent } from './subcontracting-modal-right.component';

@Component({
  selector: 'app-subcontracting-modal',
  imports: [SubcontractingModalLeftComponent, SubcontractingModalRightComponent],
  templateUrl: './subcontracting-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SubcontractingModalComponent {
  readonly fason = inject(FasonService);
}
