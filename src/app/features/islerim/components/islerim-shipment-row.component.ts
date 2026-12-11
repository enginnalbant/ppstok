import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { JobShipment } from '../../../models';
import { ShipmentsService } from '../services/shipments.service';

@Component({
  selector: 'tr[app-islerim-shipment-row]',
  imports: [MatIconModule],
  templateUrl: './islerim-shipment-row.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimShipmentRowComponent {
  readonly shipments = inject(ShipmentsService);
  readonly shipment = input.required<JobShipment>();
}
