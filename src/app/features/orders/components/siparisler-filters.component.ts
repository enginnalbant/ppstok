import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { OrderFormService } from '../services/order-form.service';
import { OrdersService } from '../services/orders.service';

@Component({
  selector: 'app-siparisler-filters',
  imports: [MatIconModule],
  templateUrl: './siparisler-filters.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SiparislerFiltersComponent {
  readonly store = inject(AppStoreService);
  readonly orders = inject(OrdersService);
  readonly orderForm = inject(OrderFormService);
}
