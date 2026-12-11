import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { OrderFormService } from '../services/order-form.service';
import { OrdersService } from '../services/orders.service';
import { SiparislerCardComponent } from './siparisler-card.component';

@Component({
  selector: 'app-siparisler-list',
  imports: [MatIconModule, SiparislerCardComponent],
  templateUrl: './siparisler-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SiparislerListComponent {
  readonly orders = inject(OrdersService);
  readonly orderForm = inject(OrderFormService);

  readonly allVisibleSelected = computed(() => {
    const active = this.orders.activeFilteredSiparisler();
    return active.length > 0 && active.every(o => this.orders.isOrderSelected(o.id));
  });
}
