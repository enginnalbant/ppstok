import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewChild, afterNextRender, computed, effect, inject, input, output
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import Chart from 'chart.js/auto';
import { getMovementTypeTone } from '../../engines/inventory-view-helpers.utils';
import {
  STOCK_REPORT_TEMPLATES, buildCategoryShareSummary, buildMonthlyBalanceLineData, type ReportTemplateId
} from '../../engines/stock-report-view.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryService } from '../../services/inventory.service';

@Component({
  selector: 'app-stok-rapor-bottom',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './stok-rapor-bottom.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokRaporBottomComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  readonly query = input<string>('');
  readonly activeTemplate = input<ReportTemplateId>('all');
  readonly selectTemplate = output<ReportTemplateId>();
  private readonly destroyRef = inject(DestroyRef);

  readonly templates = STOCK_REPORT_TEMPLATES;
  readonly categoryShares = computed(() => buildCategoryShareSummary(this.dash.analyticsReport().categoryDistribution));

  readonly recentSlips = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.inv.store.stokHareketleri();
    const filtered = q
      ? list.filter(m => m.productName.toLowerCase().includes(q) || m.productCode.toLowerCase().includes(q) || m.type.toLowerCase().includes(q))
      : list;
    return filtered.slice(0, 5).map(m => ({ ...m, tone: getMovementTypeTone(m.type) }));
  });

  @ViewChild('balanceCanvas') balanceCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('catCanvas') catCanvas?: ElementRef<HTMLCanvasElement>;

  private ready = false;
  private charts: Chart[] = [];

  constructor() {
    afterNextRender(() => {
      this.ready = true;
      this.renderCharts();
    });
    effect(() => {
      this.dash.analyticsReport();
      this.inv.stockReportRangeDays();
      if (this.ready) setTimeout(() => this.renderCharts());
    });
    this.destroyRef.onDestroy(() => this.charts.forEach(c => c.destroy()));
  }

  private renderCharts(): void {
    if (typeof window === 'undefined') return;
    this.charts.forEach(c => c.destroy());
    this.charts = [];
    const report = this.dash.analyticsReport();

    if (this.balanceCanvas?.nativeElement && report.movementTimeline.length > 0) {
      this.charts.push(new Chart(this.balanceCanvas.nativeElement, {
        type: 'line',
        data: buildMonthlyBalanceLineData(report.movementTimeline),
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { font: { size: 9 }, maxTicksLimit: 6 } },
            y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { font: { size: 9 } } }
          }
        }
      }));
    }

    if (this.catCanvas?.nativeElement && this.categoryShares().length > 0) {
      const shares = this.categoryShares();
      this.charts.push(new Chart(this.catCanvas.nativeElement, {
        type: 'doughnut',
        data: {
          labels: shares.map(s => s.label),
          datasets: [{ data: shares.map(s => s.value), backgroundColor: shares.map(s => s.color), borderColor: '#ffffff', borderWidth: 2 }]
        },
        options: { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { display: false } } }
      }));
    }
  }
}
