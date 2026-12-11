import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnChanges,
  OnDestroy,
  input,
  viewChild
} from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip
} from 'chart.js';
import type { AiChartPayload } from '../../../models';

Chart.register(
  BarController,
  BarElement,
  DoughnutController,
  ArcElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

@Component({
  selector: 'app-ai-chart-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mt-3 p-4 rounded-xl border border-zinc-200 bg-white">
      <div class="flex items-center justify-between mb-2">
        <h4 class="text-xs font-semibold text-zinc-800">{{ chart().title }}</h4>
        <span class="text-[11px] font-mono text-zinc-500">Chart.js</span>
      </div>
      <div class="relative h-52 w-full">
        <canvas #chartCanvas [attr.aria-label]="chart().title"></canvas>
      </div>
    </div>
  `
})
export class AiChartCardComponent implements AfterViewInit, OnChanges, OnDestroy {
  readonly chart = input.required<AiChartPayload>();
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('chartCanvas');
  private instance: Chart | null = null;

  ngAfterViewInit(): void {
    this.renderChart();
  }

  ngOnChanges(): void {
    if (this.canvasRef()) this.renderChart();
  }

  ngOnDestroy(): void {
    this.instance?.destroy();
    this.instance = null;
  }

  private renderChart(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    this.instance?.destroy();
    const cfg = this.chart();
    const palette = cfg.colors && cfg.colors.length > 0 ? cfg.colors : ['#0f766e', '#0284c7', '#d97706', '#7c3aed', '#dc2626'];
    this.instance = new Chart(canvas, {
      type: cfg.type,
      data: {
        labels: cfg.labels,
        datasets: [{
          label: cfg.datasetLabel,
          data: cfg.values,
          backgroundColor: palette,
          borderColor: cfg.type === 'line' ? '#0f766e' : palette,
          borderWidth: cfg.type === 'line' ? 2 : 0,
          borderRadius: cfg.type === 'bar' ? 6 : 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: cfg.type === 'doughnut', position: 'right' } },
        scales: cfg.type === 'doughnut' ? undefined : {
          y: { beginAtZero: true, grid: { color: 'rgba(15,23,42,0.06)' } },
          x: { grid: { display: false } }
        }
      }
    });
  }
}
