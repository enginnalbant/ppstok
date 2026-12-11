import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { type WizardMatchCriteria } from '../../engines/stock-wizard-view.utils';
import { StockWizardService } from '../../services/stock-wizard.service';

@Component({
  selector: 'app-stok-sihirbazi-options',
  imports: [MatIconModule],
  templateUrl: './stok-sihirbazi-options.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokSihirbaziOptionsComponent {
  readonly wizard = inject(StockWizardService);

  readonly criteriaOptions: { id: WizardMatchCriteria; label: string }[] = [
    { id: 'sku', label: 'Stok Kodu (SKU)' },
    { id: 'barcode', label: 'Barkod' },
    { id: 'name', label: 'Ürün Adı' }
  ];

  readonly notePresets = ['Haftalık Sayım', 'Dönem Sonu', 'Mal Kabul'];
}
