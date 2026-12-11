import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { StockMovementWizardService } from '../services/stock-movement-wizard.service';

@Component({
  selector: 'app-wizard-selected-list',
  imports: [DecimalPipe, FormsModule, MatIconModule],
  templateUrl: './wizard-selected-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WizardSelectedListComponent {
  readonly wizard = inject(StockMovementWizardService);

  adjustQty(partId: string, currentQty: number, step: number): void {
    const min = this.wizard.movementType() === 'Düzeltme' ? 0 : 1;
    this.wizard.setProductQuantity(partId, Math.max(min, currentQty + step));
  }

  onQtyInput(partId: string, raw: unknown): void {
    const val = Number(raw);
    this.wizard.setProductQuantity(partId, Number.isFinite(val) ? val : 0);
  }

  clearAll(): void {
    this.wizard.selectedItems.set([]);
  }
}
