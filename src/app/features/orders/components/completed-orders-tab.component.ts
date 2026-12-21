import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { getItemReceivedQty } from '../../../core/domain/order-math.utils';
import { getOrderTotalNetPayable } from '../../../core/domain/order-summary.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { getItemEffectiveTotal } from '../logic/order-filter.utils';
import { OrdersService } from '../services/orders.service';

@Component({
  selector: 'app-completed-orders-tab',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './completed-orders-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CompletedOrdersTabComponent {
  readonly store = inject(AppStoreService);
  readonly orders = inject(OrdersService);

  readonly getItemReceivedQty = getItemReceivedQty;
  readonly getItemEffectiveTotal = getItemEffectiveTotal;
  readonly getOrderTotalNetPayable = getOrderTotalNetPayable;
}
