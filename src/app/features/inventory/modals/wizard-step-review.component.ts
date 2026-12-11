import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { WizardMovementChoice } from '../engines/stock-receipt-eval.utils';
import { StockMovementWizardService } from '../services/stock-movement-wizard.service';

@Component({
  selector: 'app-wizard-step-review',
  imports: [DecimalPipe, FormsModule, MatIconModule],
  templateUrl: './wizard-step-review.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WizardStepReviewComponent {
  readonly wizard = inject(StockMovementWizardService);

  onTypeChange(next: WizardMovementChoice): void {
    this.wizard.setMovementType(next);
  }

  adjustQty(partId: string, currentQty: number, step: number): void {
    const min = this.wizard.movementType() === 'Düzeltme' ? 0 : 1;
    this.wizard.setProductQuantity(partId, Math.max(min, currentQty + step));
  }

  onQtyChange(partId: string, raw: unknown): void {
    const val = Number(raw);
    this.wizard.setProductQuantity(partId, Number.isFinite(val) ? val : 0);
  }

  formatDelta(delta: number): string {
    if (delta > 0) return `(+${delta})`;
    if (delta < 0) return `(${delta})`;
    return '(0)';
  }
}
