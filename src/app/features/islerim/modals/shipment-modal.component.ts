import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ShipmentsService } from '../services/shipments.service';

@Component({
  selector: 'app-shipment-modal',
  imports: [MatIconModule],
  templateUrl: './shipment-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ShipmentModalComponent {
  readonly shipments = inject(ShipmentsService);
}
