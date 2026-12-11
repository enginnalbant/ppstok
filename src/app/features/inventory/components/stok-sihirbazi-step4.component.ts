import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StockWizardService } from '../services/stock-wizard.service';

@Component({
  selector: 'app-stok-sihirbazi-step4',
  imports: [MatIconModule],
  templateUrl: './stok-sihirbazi-step4.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokSihirbaziStep4Component {
  readonly wizard = inject(StockWizardService);
}
