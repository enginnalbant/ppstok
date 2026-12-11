import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewChild, afterNextRender, computed, effect, inject, input, signal
} from '@angular/core';
import Chart from 'chart.js/auto';
import { buildMultiScenarioChartData, type AnalysisModelTemplateId } from '../../engines/stock-analysis-view.utils';
import { InventoryService } from '../../services/inventory.service';

@Component({
  selector: 'app-stok-analiz-charts',
  imports: [DecimalPipe],
  templateUrl: './stok-analiz-charts.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokAnalizChartsComponent {
  readonly inv = inject(InventoryService);
  readonly activeTemplate = input<AnalysisModelTemplateId>('all');
  private readonly destroyRef = inject(DestroyRef);

  readonly showOptimistic = signal<boolean>(true);
  readonly showPessimistic = signal<boolean>(true);
  readonly showSeasonality = signal<boolean>(true);

  readonly baseOnly = computed(() => !this.showOptimistic() && !this.showPessimistic() && !this.showSeasonality());

  readonly nextForecast = computed(() => {
    const pts = this.inv.stockAnalysisTrend();
    return pts.find(p => p.isForecast) ?? pts[pts.length - 1] ?? { label: 'Tahmin', quantity: 0, isForecast: true, heightPct: 0 };
  });

  @ViewChild('scenarioCanvas') scenarioCanvas?: ElementRef<HTMLCanvasElement>;
  private chart?: Chart;
  private ready = false;

  constructor() {
    afterNextRender(() => {
      this.ready = true;
      this.renderChart();
    });
    effect(() => {
      this.inv.stockAnalysisTrend();
      this.showOptimistic();
      this.showPessimistic();
      this.showSeasonality();
      if (this.ready) setTimeout(() => this.renderChart());
    });
    this.destroyRef.onDestroy(() => this.chart?.destroy());
  }

  selectBaseOnly(): void {
    const allOff = this.baseOnly();
    this.showOptimistic.set(allOff);
    this.showPessimistic.set(allOff);
    this.showSeasonality.set(allOff);
  }

  private renderChart(): void {
    if (typeof window === 'undefined' || !this.scenarioCanvas?.nativeElement) return;
    this.chart?.destroy();
    const cfg = buildMultiScenarioChartData(this.inv.stockAnalysisTrend(), {
      showOptimistic: this.showOptimistic(),
      showPessimistic: this.showPessimistic(),
      showSeasonality: this.showSeasonality()
    });
    this.chart = new Chart(this.scenarioCanvas.nativeElement, {
      type: 'bar',
      data: cfg as any,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: { boxWidth: 10, usePointStyle: true, font: { size: 10 } }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#64748b' } },
          y: { beginAtZero: true, suggestedMax: 10, grid: { color: '#f1f5f9' }, ticks: { precision: 0, font: { size: 10 }, color: '#64748b' } }
        }
      }
    });
  }
}
