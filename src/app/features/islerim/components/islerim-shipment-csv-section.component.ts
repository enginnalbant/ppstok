import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { JobShipment } from '../../../models';
import { ShipmentsService } from '../services/shipments.service';

export type CsvPreviewSectionKind = 'new' | 'duplicate' | 'missing';

@Component({
  selector: 'app-islerim-shipment-csv-section',
  imports: [MatIconModule],
  templateUrl: './islerim-shipment-csv-section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimShipmentCsvSectionComponent {
  readonly shipments = inject(ShipmentsService);
  readonly kind = input.required<CsvPreviewSectionKind>();
  readonly records = input.required<JobShipment[]>();
}
