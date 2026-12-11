import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { OrderWizardService } from '../services/order-wizard.service';
import { OrdersService } from '../services/orders.service';

@Component({
  selector: 'app-siparisler-kpi-grid',
  imports: [MatIconModule],
  templateUrl: './siparisler-kpi-grid.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SiparislerKpiGridComponent {
  readonly orders = inject(OrdersService);
  readonly wizard = inject(OrderWizardService);
}
