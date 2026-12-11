import { ChangeDetectionStrategy, Component, ElementRef, ViewChild, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import Chart from 'chart.js/auto';
import type { ReportTemplateId } from '../../../models';
import { AiAnalyticsLearningService } from '../services/ai-analytics-learning.service';

@Component({
  selector: 'app-ai-analytics-panel',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './ai-analytics-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiAnalyticsPanelComponent {
  readonly svc = inject(AiAnalyticsLearningService);
  readonly templates: readonly { id: ReportTemplateId; label: string }[] = [
    { id: 'critical_stock_forecast', label: 'Kritik Stok & Tüketim Tahmin Raporu' },
    { id: 'executive_summary', label: 'Yönetici Birleşik KPI Özeti' },
    { id: 'supplier_spend_cari', label: 'Tedarikçi Harcama & Cari Bakiye' },
    { id: 'fason_operations', label: 'Fason Operasyon & Gecikme Raporu' }
  ];

  @ViewChild('forecastCanvas') forecastCanvas?: ElementRef<HTMLCanvasElement>;
  private chart?: Chart;

  constructor() {
    effect(() => {
      const rows = this.svc.dashboard().stockForecasts.slice(0, 8);
      setTimeout(() => this.renderChart(rows.map(r => r.productCode), rows.map(r => r.coverageDays)), 0);
    });
  }

  riskTone(risk: string): string {
    if (risk === 'KRİTİK') return 'bg-red-50 text-red-700 border-red-200';
    if (risk === 'DÜŞÜK') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }

  private renderChart(labels: string[], values: number[]): void {
    const canvas = this.forecastCanvas?.nativeElement;
    if (!canvas) return;
    this.chart?.destroy();
    this.chart = new Chart(canvas, {
      type: 'bar',
      data: { labels, datasets: [{ label: 'Stok Kapsama Süresi (Gün)', data: values, backgroundColor: '#18181b', borderRadius: 4 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });
  }
}
