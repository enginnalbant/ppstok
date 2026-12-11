import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { JobShipment } from '../../../models';
import { ShipmentsService } from '../services/shipments.service';

@Component({
  selector: 'tr[app-islerim-shipment-tracking-row]',
  imports: [MatIconModule],
  templateUrl: './islerim-shipment-tracking-row.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimShipmentTrackingRowComponent {
  readonly shipments = inject(ShipmentsService);
  readonly shipment = input.required<JobShipment>();
}
