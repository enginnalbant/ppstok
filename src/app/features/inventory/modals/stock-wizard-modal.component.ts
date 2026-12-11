import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StockWizardService } from '../services/stock-wizard.service';
import { StockWizardModalStep1Component } from './stock-wizard-modal-step1.component';
import { StockWizardModalStep2Component } from './stock-wizard-modal-step2.component';

@Component({
  selector: 'app-stock-wizard-modal',
  imports: [MatIconModule, StockWizardModalStep1Component, StockWizardModalStep2Component],
  templateUrl: './stock-wizard-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockWizardModalComponent {
  readonly wizard = inject(StockWizardService);
}
