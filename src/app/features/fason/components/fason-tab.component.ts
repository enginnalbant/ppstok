import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FasonService } from '../services/fason.service';
import { FasonStatusBarComponent } from './fason-status-bar.component';
import { FasonSidebarComponent } from './fason-sidebar.component';
import { FasonCariPanelComponent } from './fason-cari-panel.component';
import { FasonPriceListPanelComponent } from './fason-price-list-panel.component';
import { FasonWorksTableComponent } from './fason-works-table.component';

@Component({
  selector: 'app-fason-tab',
  imports: [
    MatIconModule,
    FasonStatusBarComponent,
    FasonSidebarComponent,
    FasonCariPanelComponent,
    FasonPriceListPanelComponent,
    FasonWorksTableComponent
  ],
  templateUrl: './fason-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FasonTabComponent {
  readonly fason = inject(FasonService);
}
