import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { StokKarti } from '../../../models';
import { parseWizardMarkdownInput, type MarkdownParsedRow } from '../engines/wizard-markdown-parser.utils';
import { InventoryDashboardService } from '../services/inventory-dashboard.service';
import { StockMovementWizardService } from '../services/stock-movement-wizard.service';

@Component({
  selector: 'app-wizard-markdown-batch',
  imports: [FormsModule],
  templateUrl: './wizard-markdown-batch.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WizardMarkdownBatchComponent {
  readonly wizard = inject(StockMovementWizardService);
  private readonly dash = inject(InventoryDashboardService);
  readonly closed = output<void>();

  readonly markdownInput = signal<string>('');
  readonly markdownRows = signal<MarkdownParsedRow[] | null>(null);

  readonly stats = computed(() => {
    const rows = this.markdownRows();
    if (!rows) return null;
    return {
      rows,
      matchedCount: rows.filter(r => r.status === 'matched').length,
      ambiguousCount: rows.filter(r => r.status === 'ambiguous').length,
      unmatchedCount: rows.filter(r => r.status === 'unmatched').length,
      duplicateCount: rows.filter(r => r.status === 'duplicate').length,
      invalidQtyCount: rows.filter(r => r.status === 'invalid_qty').length
    };
  });

  parseMarkdown(): void {
    this.markdownRows.set(parseWizardMarkdownInput(this.markdownInput(), this.dash.activeParts()));
  }

  applyMatched(): void {
    const rows = this.markdownRows();
    if (!rows) return;
    for (const row of rows) {
      if (row.status === 'matched' && row.part) {
        this.wizard.addOrIncrementProduct(row.part, row.quantity || 1);
      }
    }
    this.markdownInput.set('');
    this.markdownRows.set(null);
    this.closed.emit();
  }

  resolveAmbiguous(part: StokKarti, qty?: number): void {
    this.wizard.addOrIncrementProduct(part, qty && qty > 0 ? qty : 1);
  }
}
