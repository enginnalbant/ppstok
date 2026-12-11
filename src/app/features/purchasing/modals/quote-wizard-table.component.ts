import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlannedOrdersService } from '../services/planned-orders.service';
import { QuoteWizardService } from '../services/quote-wizard.service';

@Component({
  selector: 'app-quote-wizard-table',
  imports: [MatIconModule],
  templateUrl: './quote-wizard-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuoteWizardTableComponent {
  readonly quoteWizard = inject(QuoteWizardService);
  readonly planned = inject(PlannedOrdersService);

  readonly vendorCols = [
    { index: 1 as const, label: '1. TEKLİF REYONU', headBg: 'bg-violet-50/5', labelColor: 'text-violet-600', focusClass: 'focus:ring-violet-500/10 focus:border-violet-600' },
    { index: 2 as const, label: '2. TEKLİF REYONU', headBg: 'bg-indigo-50/5', labelColor: 'text-indigo-600', focusClass: 'focus:ring-indigo-500/10 focus:border-indigo-600' },
    { index: 3 as const, label: '3. TEKLİF REYONU', headBg: 'bg-teal-50/5', labelColor: 'text-teal-600', focusClass: 'focus:ring-teal-500/10 focus:border-teal-600' }
  ];

  getVendorName(index: 1 | 2 | 3): string {
    return index === 1 ? this.quoteWizard.vendor1().name : index === 2 ? this.quoteWizard.vendor2().name : this.quoteWizard.vendor3().name;
  }

  getVendorPrice(index: 1 | 2 | 3, itemId: string): number | null | undefined {
    return index === 1 ? this.quoteWizard.vendor1().prices[itemId] : index === 2 ? this.quoteWizard.vendor2().prices[itemId] : this.quoteWizard.vendor3().prices[itemId];
  }

  isBestCell(itemId: string, index: 1 | 2 | 3): boolean {
    const val = this.getVendorPrice(index, itemId);
    return val !== null && val !== undefined && val > 0 && this.quoteWizard.isBestPrice(itemId, index);
  }
}
