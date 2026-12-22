import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewChild, afterNextRender, computed, effect, inject, signal
} from '@angular/core';
import Chart from 'chart.js/auto';
import { buildCategoryValueChartDataset } from '../../engines/inventory-view-helpers.utils';
import { buildThirtyDayVolumeChartData, computeHealthSharePct } from '../../engines/overview-metrics.utils';
import type { StockHealthLevel } from '../../engines/stock-engine.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { StockMovementsService } from '../../services/stock-movements.service';

@Component({
  selector: 'app-inv-overview-charts',
  imports: [],
  templateUrl: './inv-overview-charts.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvOverviewChartsComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly movements = inject(StockMovementsService);
  readonly rightChartMode = signal<'volume' | 'category'>('volume');
  readonly categoryMetricKind = signal<'value' | 'sku'>('value');
  private readonly destroyRef = inject(DestroyRef);

  readonly healthyPct = computed(() => computeHealthSharePct(this.dash.healthDistribution()));
  readonly healthLegend = computed<{ key: StockHealthLevel; label: string; dot: string; count: number }[]>(() => {
    const d = this.dash.healthDistribution();
    return [
      { key: 'out', label: 'Tükendi', dot: '#be123c', count: d.out },
      { key: 'critical', label: 'Kritik', dot: '#fb7185', count: d.critical },
      { key: 'warning', label: 'Uyarı', dot: 'var(--pp-amber-500)', count: d.warning },
      { key: 'healthy', label: 'Sağlıklı', dot: '#34d399', count: d.healthy },
      { key: 'excess', label: 'Fazla', dot: '#38bdf8', count: d.excess }
    ];
  });

  @ViewChild('healthCanvas') healthCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('rightCanvas') rightCanvas?: ElementRef<HTMLCanvasElement>;

  private ready = false;
  private charts: Chart[] = [];

  constructor() {
    afterNextRender(() => {
      this.ready = true;
      this.renderAll();
    });
    effect(() => {
      this.dash.healthDistribution();
      this.dash.analyticsReport();
      this.rightChartMode();
      if (this.ready) setTimeout(() => this.renderAll());
    });
    this.destroyRef.onDestroy(() => this.destroyCharts());
  }

  filterByHealth(level: StockHealthLevel): void {
    this.dash.selectedStatusFilter.set(level);
    this.dash.drillToView('products');
  }

  private destroyCharts(): void {
    this.charts.forEach(c => c.destroy());
    this.charts = [];
  }

  private renderAll(): void {
    if (typeof window === 'undefined') return;
    this.destroyCharts();
    const health = this.dash.healthDistribution();
    const report = this.dash.analyticsReport();

    if (this.healthCanvas?.nativeElement) {
      this.charts.push(new Chart(this.healthCanvas.nativeElement, {
        type: 'doughnut',
        data: {
          labels: ['Tükendi', 'Kritik', 'Uyarı', 'Sağlıklı', 'Fazla'],
          datasets: [{
            label: 'SKU',
            data: [health.out, health.critical, health.warning, health.healthy, health.excess],
            backgroundColor: ['#be123c', '#fb7185', 'var(--pp-amber-500)', '#34d399', '#38bdf8'],
            borderColor: '#ffffff',
            borderWidth: 2
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '74%',
          plugins: { legend: { display: false } },
          onClick: () => this.dash.drillToView('products')
        }
      }));
    }

    if (this.rightCanvas?.nativeElement) {
      if (this.rightChartMode() === 'volume' && report.movementTimeline.length > 0) {
        const vData = buildThirtyDayVolumeChartData(report.movementTimeline);
        this.charts.push(new Chart(this.rightCanvas.nativeElement, {
          type: 'bar',
          data: vData as never,
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } },
            scales: {
              x: { grid: { display: false }, ticks: { font: { size: 10 }, maxTicksLimit: 8 } },
              y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 } } }
            },
            onClick: () => this.dash.drillToView('movements')
          }
        }));
      } else if (this.rightChartMode() === 'category' && report.categoryDistribution.length > 0) {
        const cData = buildCategoryValueChartDataset(report.categoryDistribution, 6);
        this.categoryMetricKind.set(cData.metricKind);
        this.charts.push(new Chart(this.rightCanvas.nativeElement, {
          type: 'bar',
          data: cData,
          options: {
            indexAxis: 'y', responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { x: { beginAtZero: true, ticks: { font: { size: 10 } } }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } },
            onClick: () => this.dash.drillToView('products')
          }
        }));
      }
    }
  }
}
