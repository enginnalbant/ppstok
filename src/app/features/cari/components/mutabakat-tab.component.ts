import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MutabakatService } from '../services/mutabakat.service';
import { MutabakatOverviewComponent } from './mutabakat-overview.component';
import { MutabakatDetailHeaderComponent } from './mutabakat-detail-header.component';
import { MutabakatFinancialPanelComponent } from './mutabakat-financial-panel.component';
import { MutabakatOperationalPanelComponent } from './mutabakat-operational-panel.component';
import { MutabakatToolsComponent } from './mutabakat-tools.component';

@Component({
  selector: 'app-mutabakat-tab',
  imports: [
    MatIconModule,
    MutabakatOverviewComponent,
    MutabakatDetailHeaderComponent,
    MutabakatFinancialPanelComponent,
    MutabakatOperationalPanelComponent,
    MutabakatToolsComponent
  ],
  templateUrl: './mutabakat-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MutabakatTabComponent {
  readonly host = input<any>();
  readonly mutabakat = inject(MutabakatService);
}
