import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  viewChild
} from '@angular/core';
import {
  renderCategoryDonutChart,
  renderMonthlyTrendsChart
} from '../../../core/charts/dashboard-charts.utils';
import { computeCategoryShareRows } from '../logic/dashboard-analytics-view.utils';
import { DashboardService } from '../services/dashboard.service';

@Component({
  selector: 'app-dashboard-charts',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard-charts.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class DashboardChartsComponent {
  readonly dashboard = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dashboardChartContainer = viewChild<ElementRef<HTMLElement>>('dashboardChart');
  readonly dashboardCategoryChartContainer = viewChild<ElementRef<HTMLElement>>('categoryChart');

  readonly totalTrendSpend = computed(() =>
    this.dashboard.monthlyTrends().reduce((sum, pt) => sum + pt.total, 0)
  );

  readonly categoryRows = computed(() =>
    computeCategoryShareRows(this.dashboard.categorySpending())
  );

  readonly totalCategorySpend = computed(() =>
    this.dashboard.categorySpending().reduce((sum, c) => sum + c.value, 0)
  );

  private renderTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const trends = this.dashboard.monthlyTrends();
      const categories = this.dashboard.categorySpending();
      const trendsEl = this.dashboardChartContainer()?.nativeElement;
      const categoryEl = this.dashboardCategoryChartContainer()?.nativeElement;

      if (this.renderTimer !== null) clearTimeout(this.renderTimer);
      this.renderTimer = setTimeout(() => {
        renderMonthlyTrendsChart(trendsEl, trends);
        renderCategoryDonutChart(categoryEl, categories);
      }, 80);
    });

    if (typeof window !== 'undefined') {
      const onResize = () => this.renderChartsNow();
      window.addEventListener('resize', onResize);
      this.destroyRef.onDestroy(() => window.removeEventListener('resize', onResize));
    }

    this.destroyRef.onDestroy(() => {
      if (this.renderTimer !== null) clearTimeout(this.renderTimer);
    });
  }

  private renderChartsNow(): void {
    renderMonthlyTrendsChart(
      this.dashboardChartContainer()?.nativeElement,
      this.dashboard.monthlyTrends()
    );
    renderCategoryDonutChart(
      this.dashboardCategoryChartContainer()?.nativeElement,
      this.dashboard.categorySpending()
    );
  }
}
