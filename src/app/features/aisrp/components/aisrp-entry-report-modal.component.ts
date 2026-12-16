import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import {
  AisrpVisualOrchestratorService,
  buildStockEntryReport,
  buildStockEntryReportCsv,
  type EntryReportRange,
} from '../../../core/aisrp/aisrp.barrel';
import { generateStockEntryReportPdf } from '../../../core/pdf/stock-entry-report-pdf.utils';

@Component({
  selector: 'app-aisrp-entry-report-modal',
  imports: [MatIconModule],
  templateUrl: './aisrp-entry-report-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AisrpEntryReportModalComponent {
  private readonly store = inject(AppStoreService);
  readonly orchestrator = inject(AisrpVisualOrchestratorService);

  readonly range = signal<EntryReportRange>('today');
  readonly activeTab = signal<'summary' | 'details'>('summary');
  readonly isExportingPdf = signal(false);

  readonly ranges: readonly { id: EntryReportRange; label: string }[] = [
    { id: 'today', label: 'Bugün' },
    { id: '7d', label: '7 Gün' },
    { id: '30d', label: '30 Gün' },
    { id: 'all', label: 'Tümü' },
  ];

  readonly report = computed(() =>
    buildStockEntryReport(
      this.store.invDb.stockReceipts(),
      this.store.stokHareketleri(),
      this.store.stokKartlari(),
      this.range()
    )
  );

  close(): void {
    this.orchestrator.entryReportModalOpen.set(false);
  }

  async downloadPdf(): Promise<void> {
    if (this.isExportingPdf()) return;
    this.isExportingPdf.set(true);
    try {
      await generateStockEntryReportPdf(this.report());
    } finally {
      this.isExportingPdf.set(false);
    }
  }

  downloadExcelCsv(): void {
    const rep = this.report();
    const csv = buildStockEntryReportCsv(rep);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Stok_Giris_Raporu_${rep.range}_${rep.generatedAt.slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }
}
