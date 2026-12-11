import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ShipmentsService } from '../services/shipments.service';
import { IslerimShipmentCsvPreviewComponent } from './islerim-shipment-csv-preview.component';

@Component({
  selector: 'app-islerim-shipment-wizard',
  imports: [MatIconModule, IslerimShipmentCsvPreviewComponent],
  templateUrl: './islerim-shipment-wizard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimShipmentWizardComponent {
  readonly shipments = inject(ShipmentsService);
}
