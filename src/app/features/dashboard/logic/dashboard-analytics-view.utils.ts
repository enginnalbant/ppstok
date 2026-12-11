import type { CategorySpendPoint, MonthlyTrendPoint } from '../../../core/charts/dashboard-charts.utils';

export interface CategoryShareRow {
  name: string;
  value: number;
  percent: number;
  dotClass: string;
}

export function computeMonthlyDeltaPercent(trends: MonthlyTrendPoint[]): number {
  if (trends.length < 2) return 0;
  const curr = trends[trends.length - 1]?.total || 0;
  const prev = trends[trends.length - 2]?.total || 0;
  if (prev <= 0) return curr > 0 ? 100 : 0;
  return Math.round(((curr - prev) / prev) * 1000) / 10;
}

export function buildSparklinePath(values: number[], width = 84, height = 28): string {
  const safe = values.length > 1 ? values : [0, 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  return safe
    .map((val, idx) => {
      const x = Math.round((idx / (safe.length - 1)) * width * 10) / 10;
      const y = Math.round((height - 4 - ((val - min) / span) * (height - 8)) * 10) / 10;
      return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
    })
    .join(' ');
}

export function computeCategoryShareRows(spending: CategorySpendPoint[]): CategoryShareRow[] {
  const dots = ['bg-indigo-500', 'bg-emerald-500', 'bg-rose-500', 'bg-slate-400'];
  const total = spending.reduce((s, c) => s + c.value, 0);
  return spending.slice(0, 4).map((c, idx) => ({
    name: c.name,
    value: c.value,
    percent: total > 0 ? Math.round((c.value / total) * 100) : 0,
    dotClass: dots[idx % dots.length]
  }));
}
