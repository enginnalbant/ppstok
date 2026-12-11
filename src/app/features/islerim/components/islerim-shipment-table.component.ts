import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ShipmentsService } from '../services/shipments.service';
import { IslerimShipmentRowComponent } from './islerim-shipment-row.component';
import { IslerimShipmentTrackingRowComponent } from './islerim-shipment-tracking-row.component';

@Component({
  selector: 'app-islerim-shipment-table',
  imports: [MatIconModule, IslerimShipmentRowComponent, IslerimShipmentTrackingRowComponent],
  templateUrl: './islerim-shipment-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimShipmentTableComponent {
  readonly shipments = inject(ShipmentsService);
}
