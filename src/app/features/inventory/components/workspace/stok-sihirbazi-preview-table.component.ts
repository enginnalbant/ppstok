import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import type { StockWizardParsedItem } from '../../../../core/import-export/stock-wizard-analyzer.utils';
import { filterParsedWizardItems } from '../../engines/stock-wizard-view.utils';

@Component({
  selector: 'app-stok-sihirbazi-preview-table',
  templateUrl: './stok-sihirbazi-preview-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokSihirbaziPreviewTableComponent {
  readonly items = input.required<StockWizardParsedItem[]>();
  readonly searchQuery = input<string>('');

  readonly rowLimit = signal<number>(200);

  readonly filteredAll = computed(() =>
    filterParsedWizardItems(this.items(), this.searchQuery())
  );

  readonly visibleRows = computed(() =>
    this.filteredAll().slice(0, this.rowLimit())
  );

  showMoreRows(): void {
    this.rowLimit.update(n => n + 300);
  }

  showAllRows(): void {
    this.rowLimit.set(this.filteredAll().length);
  }
}
