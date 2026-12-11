import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ShipmentsService } from '../services/shipments.service';

@Component({
  selector: 'app-islerim-shipment-metrics',
  imports: [MatIconModule],
  templateUrl: './islerim-shipment-metrics.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimShipmentMetricsComponent {
  readonly shipments = inject(ShipmentsService);
}
