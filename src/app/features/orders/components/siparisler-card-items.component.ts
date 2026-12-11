import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { Siparis } from '../../../models';
import {
  getItemNetPayable,
  getItemReceivedQty,
  getItemRemainingQty,
  getItemTotalWithVat
} from '../../../core/domain/order-math.utils';
import { OrderDeliveryService } from '../services/order-delivery.service';

@Component({
  selector: 'app-siparisler-card-items',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './siparisler-card-items.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SiparislerCardItemsComponent {
  readonly order = input.required<Siparis>();
  readonly delivery = inject(OrderDeliveryService);

  readonly getItemNetPayable = getItemNetPayable;
  readonly getItemTotalWithVat = getItemTotalWithVat;
  readonly getItemReceivedQty = getItemReceivedQty;
  readonly getItemRemainingQty = getItemRemainingQty;
}
