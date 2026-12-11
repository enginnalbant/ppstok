import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ShipmentsService } from '../services/shipments.service';
import { IslerimShipmentCsvSectionComponent } from './islerim-shipment-csv-section.component';

@Component({
  selector: 'app-islerim-shipment-csv-preview',
  imports: [MatIconModule, IslerimShipmentCsvSectionComponent],
  templateUrl: './islerim-shipment-csv-preview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimShipmentCsvPreviewComponent {
  readonly shipments = inject(ShipmentsService);
}
