import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { OrderFormService } from '../services/order-form.service';

@Component({
  selector: 'app-order-modal-general',
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './order-modal-general.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OrderModalGeneralComponent {
  readonly form = inject(OrderFormService);
}
