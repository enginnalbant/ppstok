import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewChild, afterNextRender, computed, effect, inject, input
} from '@angular/core';
import Chart from 'chart.js/auto';
import { computeAbcXyzSummary, type AnalysisModelTemplateId } from '../../engines/stock-analysis-view.utils';
import { buildCategoryShareSummary } from '../../engines/stock-report-view.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';

@Component({
  selector: 'app-stok-analiz-matrix',
  templateUrl: './stok-analiz-matrix.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokAnalizMatrixComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly activeTemplate = input<AnalysisModelTemplateId>('all');
  private readonly destroyRef = inject(DestroyRef);

  readonly matrix = computed(() => computeAbcXyzSummary(this.dash.partSummaries()));
  readonly gaugeDashOffset = computed(() => +(144.51 * (1 - this.matrix().efficiencyPct / 100)).toFixed(2));
  readonly capitalShares = computed(() => buildCategoryShareSummary(this.dash.analyticsReport().categoryDistribution));

  @ViewChild('capitalCanvas') capitalCanvas?: ElementRef<HTMLCanvasElement>;
  private chart?: Chart;
  private ready = false;

  constructor() {
    afterNextRender(() => {
      this.ready = true;
      this.renderChart();
    });
    effect(() => {
      this.capitalShares();
      if (this.ready) setTimeout(() => this.renderChart());
    });
    this.destroyRef.onDestroy(() => this.chart?.destroy());
  }

  private renderChart(): void {
    if (typeof window === 'undefined' || !this.capitalCanvas?.nativeElement) return;
    const shares = this.capitalShares();
    if (shares.length === 0) return;
    this.chart?.destroy();
    this.chart = new Chart(this.capitalCanvas.nativeElement, {
      type: 'doughnut',
      data: {
        labels: shares.map(s => s.label),
        datasets: [{
          data: shares.map(s => Math.max(1, s.value)),
          backgroundColor: shares.map(s => s.color),
          borderColor: '#ffffff',
          borderWidth: 2
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { display: false } } }
    });
  }
}
