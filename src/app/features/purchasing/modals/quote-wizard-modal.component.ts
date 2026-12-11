import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { QuoteWizardService } from '../services/quote-wizard.service';
import { QuoteWizardTableComponent } from './quote-wizard-table.component';
import { QuoteWizardVendorsComponent } from './quote-wizard-vendors.component';

@Component({
  selector: 'app-quote-wizard-modal',
  imports: [MatIconModule, QuoteWizardVendorsComponent, QuoteWizardTableComponent],
  templateUrl: './quote-wizard-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuoteWizardModalComponent {
  readonly quoteWizard = inject(QuoteWizardService);
}
