import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { QuoteWizardService } from '../services/quote-wizard.service';

@Component({
  selector: 'app-quote-wizard-vendors',
  imports: [CommonModule, MatIconModule],
  templateUrl: './quote-wizard-vendors.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuoteWizardVendorsComponent {
  readonly store = inject(AppStoreService);
  readonly quoteWizard = inject(QuoteWizardService);

  readonly vendorConfigs = [
    { index: 1 as const, label: '1. Tedarikçi Firma', barClass: 'bg-violet-600', textClass: 'text-violet-600', focusClass: 'focus:border-violet-600 focus:ring-violet-500/10' },
    { index: 2 as const, label: '2. Tedarikçi Firma', barClass: 'bg-indigo-600', textClass: 'text-indigo-600', focusClass: 'focus:border-indigo-600 focus:ring-indigo-500/10' },
    { index: 3 as const, label: '3. Tedarikçi Firma', barClass: 'bg-teal-600', textClass: 'text-teal-600', focusClass: 'focus:border-teal-600 focus:ring-teal-500/10' }
  ];

  getVendorName(index: 1 | 2 | 3): string {
    return index === 1 ? this.quoteWizard.vendor1().name : index === 2 ? this.quoteWizard.vendor2().name : this.quoteWizard.vendor3().name;
  }
}
