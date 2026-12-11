import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IslerimShipmentMetricsComponent } from './islerim-shipment-metrics.component';
import { IslerimShipmentWizardComponent } from './islerim-shipment-wizard.component';
import { IslerimShipmentTableComponent } from './islerim-shipment-table.component';

@Component({
  selector: 'app-islerim-sevkiyatlar',
  imports: [
    IslerimShipmentMetricsComponent,
    IslerimShipmentWizardComponent,
    IslerimShipmentTableComponent
  ],
  templateUrl: './islerim-sevkiyatlar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimSevkiyatlarComponent {}
