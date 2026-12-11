import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { OrderFormService } from '../services/order-form.service';

@Component({
  selector: 'app-order-modal-footer',
  imports: [DecimalPipe],
  templateUrl: './order-modal-footer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OrderModalFooterComponent {
  readonly form = inject(OrderFormService);
}
