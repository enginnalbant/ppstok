import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { Siparis } from '../../../models';
import {
  getOrderDueDateStatus,
  getOrderPercentFulfillment,
  getOrderStatus
} from '../../../core/domain/order-status.utils';
import {
  getCleanOrderNotes,
  getOrderTotalDiscount,
  getOrderTotalNetPayable,
  getOrderTotalTevkifat,
  getOrderTotalWithVat
} from '../../../core/domain/order-summary.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { OrderFormService } from '../services/order-form.service';
import { OrdersService } from '../services/orders.service';
import { SiparislerCardItemsComponent } from './siparisler-card-items.component';

@Component({
  selector: 'app-siparisler-card',
  imports: [DecimalPipe, MatIconModule, SiparislerCardItemsComponent],
  templateUrl: './siparisler-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SiparislerCardComponent {
  readonly order = input.required<Siparis>();
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);
  readonly orders = inject(OrdersService);
  readonly orderForm = inject(OrderFormService);

  readonly getDueDateStatus = getOrderDueDateStatus;
  readonly getOrderPercentFulfillment = getOrderPercentFulfillment;
  readonly getOrderStatus = getOrderStatus;
  readonly getOrderTotalNetPayable = getOrderTotalNetPayable;
  readonly getOrderTotalDiscount = getOrderTotalDiscount;
  readonly getOrderTotalTevkifat = getOrderTotalTevkifat;
  readonly getOrderTotalWithVat = getOrderTotalWithVat;
  readonly getCleanOrderNotes = getCleanOrderNotes;
}
