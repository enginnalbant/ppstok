import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { loadPdfUnicodeFont, pdfSafe } from '../../../../core/pdf/pdf-font.utils';
import { AppUiService } from '../../../../core/state/app-ui.service';
import {
  buildMovementsExportCsv,
  computeDatePresetRange,
  type DatePreset
} from '../../engines/inventory-ledger-view.utils';
import { detectRepeatedDiscrepancies, filterLedgerEntries } from '../../engines/ledger-engine.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { StockMovementsService } from '../../services/stock-movements.service';
import { StokHareketleriTableComponent } from '../stok-hareketleri-table.component';
import { InvLedgerTableComponent } from './inv-ledger-table.component';
import { InvMovementsTopComponent } from './inv-movements-top.component';

@Component({
  selector: 'app-inv-movements-view',
  imports: [
    DecimalPipe, FormsModule, MatIconModule,
    InvMovementsTopComponent, StokHareketleriTableComponent, InvLedgerTableComponent
  ],
  templateUrl: './inv-movements-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvMovementsViewComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly movements = inject(StockMovementsService);
  readonly ui = inject(AppUiService);

  readonly mode = signal<'slips' | 'ledger'>('slips');
  readonly opFilter = signal<string>('ALL');
  readonly dateFrom = signal<string>('');
  readonly dateTo = signal<string>('');
  readonly datePreset = signal<DatePreset>('all');
  readonly showColumnsMenu = signal<boolean>(false);
  readonly showBalanceCol = signal<boolean>(true);
  readonly showNotesCol = signal<boolean>(true);

  readonly entries = computed(() =>
    filterLedgerEntries(
      this.dash.unifiedLedger(),
      this.dash.unifiedSearchQuery() || this.movements.stockMovementProductCodeFilter(),
      this.opFilter(),
      this.dateFrom() || undefined,
      this.dateTo() || undefined
    )
  );

  readonly periodTotals = computed(() => {
    const slips = this.movements.filteredStokHareketleri();
    let inQty = 0;
    let outQty = 0;
    for (const s of slips) {
      if (s.type === 'Giriş') inQty += s.quantity;
      else if (s.type === 'Çıkış' || s.type === 'Fire/Hurda' || s.type === 'İade') outQty += s.quantity;
    }
    return { inQty, outQty, netDelta: inQty - outQty, slipCount: slips.length, ledgerCount: this.entries().length };
  });

  readonly discrepancies = computed(() => detectRepeatedDiscrepancies(this.dash.unifiedLedger(), 2));

  onProductFilterChange(code: string): void {
    this.movements.stockMovementProductCodeFilter.set(code);
  }

  applyDatePreset(preset: DatePreset): void {
    this.datePreset.set(preset);
    const range = computeDatePresetRange(preset, this.ui.todayIsoDate);
    this.movements.stockMovementDateFrom.set(range.from);
    this.movements.stockMovementDateTo.set(range.to);
    this.dateFrom.set(range.from);
    this.dateTo.set(range.to);
  }

  openBulkWizard(): void {
    this.ui.activeTab.set('stok_sihirbazi');
  }

  exportExcelCsv(): void {
    const csv = buildMovementsExportCsv(this.movements.filteredStokHareketleri());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Stok_Hareketleri_${this.ui.todayIsoDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async exportPdfReport(): Promise<void> {
    const { jsPDF } = await import('jspdf');
    const autoTable = (await import('jspdf-autotable')).default;
    const doc = new jsPDF('p', 'mm', 'a4');
    const hasFont = await loadPdfUnicodeFont(doc);
    const fontName = hasFont ? 'Roboto' : 'helvetica';
    const s = (v: string | number | undefined) => pdfSafe(String(v ?? ''), hasFont);
    doc.setFont(fontName, 'bold');
    doc.setFontSize(14);
    doc.text(s('STOK HAREKETLERİ & DENETİM DEFTERİ RAPORU'), 14, 16);
    doc.setFont(fontName, 'normal');
    doc.setFontSize(9);
    doc.text(s(`Tarih: ${this.ui.todayIsoDate} | Kayıt Sayısı: ${this.periodTotals().slipCount}`), 14, 22);
    autoTable(doc, {
      startY: 28,
      head: [[s('Tarih'), s('Fiş No'), s('İşlem'), s('Kod'), s('Ürün'), s('Miktar')]],
      body: this.movements.filteredStokHareketleri().slice(0, 120).map(m => [
        s(m.date), s(m.fisNo), s(m.type), s(m.productCode), s(m.productName), `${m.quantity} ${s(m.unit || '')}`
      ]),
      styles: { font: fontName, fontSize: 8 },
      headStyles: { fillColor: [5, 150, 105] }
    });
    doc.save(`Stok_Hareketleri_${this.ui.todayIsoDate}.pdf`);
  }
}
