import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { FasonPricingService } from '../services/fason-pricing.service';
import { FasonPriceListHistoryComponent } from './fason-price-list-history.component';

@Component({
  selector: 'app-fason-price-list-panel',
  imports: [DecimalPipe, MatIconModule, FasonPriceListHistoryComponent],
  templateUrl: './fason-price-list-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FasonPriceListPanelComponent {
  readonly store = inject(AppStoreService);
  readonly pricing = inject(FasonPricingService);
}
