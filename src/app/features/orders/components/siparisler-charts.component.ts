import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { OrdersService } from '../services/orders.service';

@Component({
  selector: 'app-siparisler-charts',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './siparisler-charts.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SiparislerChartsComponent {
  readonly orders = inject(OrdersService);
}
