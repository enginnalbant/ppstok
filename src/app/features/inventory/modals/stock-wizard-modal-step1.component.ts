import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StockWizardService } from '../services/stock-wizard.service';

@Component({
  selector: 'app-stock-wizard-modal-step1',
  imports: [MatIconModule],
  templateUrl: './stock-wizard-modal-step1.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockWizardModalStep1Component {
  readonly wizard = inject(StockWizardService);
}
