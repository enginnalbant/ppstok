import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { OrderWizardService } from '../services/order-wizard.service';
import { OrdersService } from '../services/orders.service';

@Component({
  selector: 'app-siparisler-control-bar',
  imports: [MatIconModule],
  templateUrl: './siparisler-control-bar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SiparislerControlBarComponent {
  readonly orders = inject(OrdersService);
  readonly wizard = inject(OrderWizardService);
}
