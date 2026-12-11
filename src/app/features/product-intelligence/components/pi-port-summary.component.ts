import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-port-summary',
  standalone: true,
  imports: [],
  templateUrl: './pi-port-summary.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiPortSummaryComponent {
  readonly pi = inject(ProductIntelligenceService);

  readonly viewMode = signal<'summary' | 'deep'>('summary');
  readonly groupFilter = signal<string>('ALL');
  readonly showPasteBox = signal<boolean>(false);
  readonly pasteText = signal<string>('');

  readonly anaGroups = computed(() => {
    const set = new Set(this.pi.portCatalog.summaryRows().map(r => r.anaGrup));
    return Array.from(set);
  });

  readonly filteredSummary = computed(() => {
    const g = this.groupFilter();
    const rows = this.pi.portCatalog.summaryRows();
    return g === 'ALL' ? rows : rows.filter(r => r.anaGrup === g);
  });

  readonly filteredDeep = computed(() => {
    const g = this.groupFilter();
    const rows = this.pi.portCatalog.deepBreakdown();
    return g === 'ALL' ? rows : rows.filter(r => r.anaGrup === g);
  });

  async loadDefaultCatalog(): Promise<void> {
    const fallback = this.pi.catalogInputs().map(c => ({
      id: c.productId,
      stockCode: c.sku ?? '',
      productName: c.productName,
      anaDepoQty: c.stockQty ?? 0
    }));
    const count = await this.pi.portCatalog.loadDefaultPortCatalog(fallback);
    if (count > 0) {
      this.pi.governance.notify(`${count} kalem Port Pilates taksonomisi ile sınıflandırıldı.`);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const count = this.pi.portCatalog.classifyRawCsv(text, file.name);
      this.pi.governance.notify(`${file.name}: ${count} satır sınıflandırıldı.`);
      if (input) input.value = '';
    };
    reader.readAsText(file, 'utf-8');
  }

  analyzePasted(): void {
    const raw = this.pasteText().trim();
    if (!raw) return;
    const count = this.pi.portCatalog.classifyRawCsv(raw, 'Yapıştırılan Stok Listesi');
    this.showPasteBox.set(false);
    this.pi.governance.notify(`Yapıştırılan listeden ${count} kalem sınıflandırıldı.`);
  }

  downloadCsv(): void {
    const csv = this.pi.portCatalog.exportClassifiedCsv();
    if (!csv) return;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `port-pilates-kategorili-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
