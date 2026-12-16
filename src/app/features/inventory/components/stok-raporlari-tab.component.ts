import { ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { buildStockEntryReport } from '../../../core/aisrp/sessions/stock-entry-report.utils';
import { generateStockEntryReportPdf } from '../../../core/pdf/stock-entry-report-pdf.utils';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { InventorySubView } from '../../../models';
import { STOCK_REPORT_TEMPLATES, buildStockReportCsv, type ReportTemplateId } from '../engines/stock-report-view.utils';
import { InventoryDashboardService } from '../services/inventory-dashboard.service';
import { InventoryService } from '../services/inventory.service';
import { InvProductInspectorComponent } from './workspace/inv-product-inspector.component';
import { StokRaporBottomComponent } from './workspace/stok-rapor-bottom.component';
import { StokRaporKpisComponent } from './workspace/stok-rapor-kpis.component';
import { StokRaporMiddleComponent } from './workspace/stok-rapor-middle.component';

@Component({
  selector: 'app-stok-raporlari-tab',
  imports: [
    MatIconModule,
    StokRaporKpisComponent,
    StokRaporMiddleComponent,
    StokRaporBottomComponent,
    InvProductInspectorComponent
  ],
  templateUrl: './stok-raporlari-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokRaporlariTabComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  private readonly ui = inject(AppUiService);

  readonly reportSearch = signal<string>('');
  readonly activeTemplate = signal<ReportTemplateId>('all');
  readonly showTemplatesBar = signal<boolean>(true);
  readonly templates = STOCK_REPORT_TEMPLATES;

  @ViewChild('reportSearchInput') searchInput?: ElementRef<HTMLInputElement>;

  readonly navLinks: { id: InventorySubView | 'reports'; label: string; icon: string }[] = [
    { id: 'overview', label: 'Genel Bakış', icon: 'home' },
    { id: 'products', label: 'Ürünler & Hareketler', icon: 'inventory_2' },
    { id: 'movements', label: 'Hareketler & Defter', icon: 'swap_horiz' },
    { id: 'receipts', label: 'Fişler', icon: 'receipt_long' },
    { id: 'reports', label: 'Raporlar', icon: 'analytics' },
    { id: 'settings', label: 'Ayarlar', icon: 'tune' }
  ];

  @HostListener('window:keydown', ['$event'])
  onKeydown(ev: KeyboardEvent): void {
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      this.searchInput?.nativeElement.focus();
      this.searchInput?.nativeElement.select();
    }
  }

  navigateTab(id: InventorySubView | 'reports'): void {
    if (id === 'reports') return;
    this.ui.activeTab.set('stoklar');
    this.dash.setSubView(id);
  }

  cycleRange(): void {
    this.inv.cycleStockReportRange();
    const d = this.inv.stockReportRangeDays();
    this.dash.reportRangeDays.set(d === 0 ? 365 : d);
  }

  setTemplate(id: ReportTemplateId): void {
    this.activeTemplate.set(id);
  }

  async exportStockEntryReportPdf(): Promise<void> {
    const rep = buildStockEntryReport(
      this.dash.store.invDb.stockReceipts(),
      this.dash.store.stokHareketleri(),
      this.dash.store.stokKartlari(),
      'all'
    );
    await generateStockEntryReportPdf(rep);
  }

  exportExcelCsv(): void {
    const csv = buildStockReportCsv(
      this.activeTemplate(),
      this.dash.activeParts(),
      this.dash.partSummaries(),
      this.dash.unifiedLedger(),
      this.dash.warehouseUtilizations()
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Stok_Raporu_${this.activeTemplate()}_${this.ui.todayIsoDate}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }
}
