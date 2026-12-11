import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { FasonPricingService } from '../services/fason-pricing.service';

@Component({
  selector: 'app-price-list-wizard-modal',
  imports: [MatIconModule],
  templateUrl: './price-list-wizard-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PriceListWizardModalComponent {
  readonly store = inject(AppStoreService);
  readonly pricing = inject(FasonPricingService);
}
