import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { OrderFormService } from '../services/order-form.service';
import { OrderModalItemRowComponent } from './order-modal-item-row.component';

@Component({
  selector: 'app-order-modal-items',
  imports: [MatIconModule, OrderModalItemRowComponent],
  templateUrl: './order-modal-items.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OrderModalItemsComponent {
  readonly form = inject(OrderFormService);
}
