import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { PlannedOrdersService } from '../services/planned-orders.service';

@Component({
  selector: 'app-planned-modal-form',
  imports: [ReactiveFormsModule],
  templateUrl: './planned-modal-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlannedModalFormComponent {
  readonly planned = inject(PlannedOrdersService);
}
