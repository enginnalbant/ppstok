import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StockWizardService } from '../services/stock-wizard.service';
import { StokSihirbaziOptionsComponent } from './workspace/stok-sihirbazi-options.component';
import { StokSihirbaziPreviewTableComponent } from './workspace/stok-sihirbazi-preview-table.component';

@Component({
  selector: 'app-stok-sihirbazi-step1',
  imports: [MatIconModule, StokSihirbaziOptionsComponent, StokSihirbaziPreviewTableComponent],
  templateUrl: './stok-sihirbazi-step1.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokSihirbaziStep1Component {
  readonly wizard = inject(StockWizardService);
  readonly isDragOver = signal<boolean>(false);
  readonly preferredMode = signal<'table' | 'raw' | null>(null);

  readonly lineNumbers = computed(() =>
    Array.from({ length: this.wizard.inputDiagnostics().lineCount }, (_, i) => String(i + 1).padStart(2, '0'))
  );

  readonly activeViewMode = computed<'table' | 'raw'>(() => {
    const hasRows = this.wizard.inputDiagnostics().previewItems.length > 0;
    if (!hasRows) return 'raw';
    const pref = this.preferredMode();
    if (pref) return pref;
    return this.wizard.loadedFileName() ? 'table' : 'raw';
  });

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.wizard.bulkStockWizardStep() === 1 && this.wizard.bulkStockWizardInput()) {
      this.clearInput();
    }
  }

  onFileSelected(ev: Event): void {
    this.preferredMode.set('table');
    this.wizard.onStockWizardFileSelected(ev);
  }

  onFileDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.isDragOver.set(false);
    const file = ev.dataTransfer?.files?.[0];
    if (!file) return;
    this.preferredMode.set('table');
    this.wizard.loadStockWizardFile(file);
  }

  setManualInput(value: string): void {
    this.wizard.setManualWizardInput(value);
    if (!value.trim()) this.preferredMode.set(null);
  }

  clearInput(): void {
    this.preferredMode.set(null);
    this.wizard.setManualWizardInput('');
  }

  syncGutterScroll(textarea: HTMLTextAreaElement, gutter: HTMLElement): void {
    gutter.scrollTop = textarea.scrollTop;
  }

  cancelOrGoBack(): void {
    if (this.wizard.bulkStockWizardInput().trim()) {
      this.preferredMode.set(null);
      this.wizard.resetBulkWizard();
      return;
    }
    this.wizard.goToStoklarTab();
  }
}
