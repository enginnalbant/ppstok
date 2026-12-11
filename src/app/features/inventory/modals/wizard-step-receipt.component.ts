import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { StockMovementWizardService } from '../services/stock-movement-wizard.service';

interface DescriptionPreset {
  label: string;
  chipClass: string;
}

const DESCRIPTION_CHIPS: DescriptionPreset[] = [
  { label: 'İlk stok girişi', chipClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' },
  { label: 'Tedarikçi teslimatı', chipClass: 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100' },
  { label: 'Üretim sarfı', chipClass: 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100' },
  { label: 'Hasarlı ürün çıkışı', chipClass: 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100' },
  { label: 'Dönemsel sayım düzeltmesi', chipClass: 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100' }
];

@Component({
  selector: 'app-wizard-step-receipt',
  imports: [FormsModule, MatIconModule],
  templateUrl: './wizard-step-receipt.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WizardStepReceiptComponent {
  readonly wizard = inject(StockMovementWizardService);
  readonly chips = DESCRIPTION_CHIPS;

  appendChip(text: string): void {
    const curr = this.wizard.description().trim();
    this.wizard.description.set(curr ? `${curr} · ${text}` : text);
  }
}
