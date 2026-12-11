import { ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { InventorySubView } from '../../../models';
import { ANALYSIS_TEMPLATE_CARDS, buildEoqProposalRows, type AnalysisModelTemplateId } from '../engines/stock-analysis-view.utils';
import { InventoryDashboardService } from '../services/inventory-dashboard.service';
import { InventoryService } from '../services/inventory.service';
import { StokAnalizInsightsComponent } from './stok-analiz-insights.component';
import { InvProductInspectorComponent } from './workspace/inv-product-inspector.component';
import { StokAnalizBottomComponent } from './workspace/stok-analiz-bottom.component';
import { StokAnalizChartsComponent } from './workspace/stok-analiz-charts.component';
import { StokAnalizKpisComponent } from './workspace/stok-analiz-kpis.component';
import { StokAnalizMatrixComponent } from './workspace/stok-analiz-matrix.component';

@Component({
  selector: 'app-stok-analiz-tab',
  imports: [
    MatIconModule,
    StokAnalizKpisComponent,
    StokAnalizChartsComponent,
    StokAnalizMatrixComponent,
    StokAnalizBottomComponent,
    StokAnalizInsightsComponent,
    InvProductInspectorComponent
  ],
  templateUrl: './stok-analiz-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokAnalizTabComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  private readonly ui = inject(AppUiService);
  readonly host = input<any>();

  readonly analysisSearch = signal<string>('');
  readonly activeTemplate = signal<AnalysisModelTemplateId>('all');
  readonly templates = ANALYSIS_TEMPLATE_CARDS;

  @ViewChild('analysisSearchInput') searchInput?: ElementRef<HTMLInputElement>;

  readonly navLinks: { id: InventorySubView | 'analysis'; label: string; icon: string }[] = [
    { id: 'overview', label: 'Genel Bakış', icon: 'home' },
    { id: 'products', label: 'Ürünler & Hareketler', icon: 'inventory_2' },
    { id: 'movements', label: 'Hareketler & Defter', icon: 'swap_horiz' },
    { id: 'receipts', label: 'Fişler', icon: 'receipt_long' },
    { id: 'analysis', label: 'Analiz & Öngörüler', icon: 'analytics' },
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

  navigateTab(id: InventorySubView | 'analysis'): void {
    if (id === 'analysis') return;
    this.ui.activeTab.set('stoklar');
    this.dash.setSubView(id);
  }

  toggleTemplate(id: Exclude<AnalysisModelTemplateId, 'all'>): void {
    this.activeTemplate.set(this.activeTemplate() === id ? 'all' : id);
  }

  exportAnalysisModel(): void {
    const rows = buildEoqProposalRows(
      this.dash.purchaseRequirements(),
      this.dash.activeParts(),
      this.dash.unifiedLedger(),
      this.inv.store.invDb.supplierParts(),
      this.activeTemplate(),
      this.analysisSearch()
    );
    const header = 'Kod;Urun;Analiz;Mevcut;ROP;OnerilenEOQ;Risk';
    const body = rows.map(r => `${r.productCode};${r.productName};${r.analysisType};${r.available};${r.safetyStock};${r.recommendedEoq};${r.riskLabel}`);
    const blob = new Blob([[header, ...body].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Stok_Analiz_Modeli_${this.ui.todayIsoDate}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }
}
