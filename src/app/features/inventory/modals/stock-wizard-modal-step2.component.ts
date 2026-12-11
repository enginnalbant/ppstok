import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StockWizardService } from '../services/stock-wizard.service';

@Component({
  selector: 'app-stock-wizard-modal-step2',
  imports: [MatIconModule],
  templateUrl: './stock-wizard-modal-step2.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockWizardModalStep2Component {
  readonly wizard = inject(StockWizardService);
}
