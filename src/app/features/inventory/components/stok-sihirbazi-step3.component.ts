import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StockWizardService } from '../services/stock-wizard.service';

@Component({
  selector: 'app-stok-sihirbazi-step3',
  imports: [MatIconModule],
  templateUrl: './stok-sihirbazi-step3.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokSihirbaziStep3Component {
  readonly wizard = inject(StockWizardService);
}
