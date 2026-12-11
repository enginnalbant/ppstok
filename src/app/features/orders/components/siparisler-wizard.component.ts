import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { OrderWizardService } from '../services/order-wizard.service';

@Component({
  selector: 'app-siparisler-wizard',
  imports: [MatIconModule],
  templateUrl: './siparisler-wizard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SiparislerWizardComponent {
  readonly store = inject(AppStoreService);
  readonly wizard = inject(OrderWizardService);
}
