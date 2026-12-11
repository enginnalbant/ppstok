import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { getItemRemainingQty } from '../../../core/domain/order-math.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { OrderDeliveryService } from '../services/order-delivery.service';

@Component({
  selector: 'app-delivery-modal',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './delivery-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DeliveryModalComponent {
  readonly store = inject(AppStoreService);
  readonly delivery = inject(OrderDeliveryService);

  readonly getItemRemainingQty = getItemRemainingQty;
}
