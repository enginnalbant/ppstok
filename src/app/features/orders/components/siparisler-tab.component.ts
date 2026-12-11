import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { OrderWizardService } from '../services/order-wizard.service';
import { OrdersService } from '../services/orders.service';
import { SiparislerChartsComponent } from './siparisler-charts.component';
import { SiparislerControlBarComponent } from './siparisler-control-bar.component';
import { SiparislerFiltersComponent } from './siparisler-filters.component';
import { SiparislerKpiGridComponent } from './siparisler-kpi-grid.component';
import { SiparislerListComponent } from './siparisler-list.component';
import { SiparislerWizardComponent } from './siparisler-wizard.component';

@Component({
  selector: 'app-siparisler-tab',
  imports: [
    SiparislerControlBarComponent,
    SiparislerKpiGridComponent,
    SiparislerChartsComponent,
    SiparislerWizardComponent,
    SiparislerFiltersComponent,
    SiparislerListComponent
  ],
  templateUrl: './siparisler-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SiparislerTabComponent {
  readonly orders = inject(OrdersService);
  readonly wizard = inject(OrderWizardService);
}
