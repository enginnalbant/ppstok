import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlannedOrdersService } from '../services/planned-orders.service';
import { RequisitionsService } from '../services/requisitions.service';
import { PlannedModalFormComponent } from './planned-modal-form.component';
import { PlannedModalWizardComponent } from './planned-modal-wizard.component';

@Component({
  selector: 'app-planned-modal',
  imports: [MatIconModule, PlannedModalWizardComponent, PlannedModalFormComponent],
  templateUrl: './planned-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlannedModalComponent {
  readonly planned = inject(PlannedOrdersService);
  readonly reqs = inject(RequisitionsService);
}
