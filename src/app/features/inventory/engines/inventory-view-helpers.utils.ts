import type { InventoryLedgerEntry, StockItem, StokHareketi, StokKarti } from '../../../models';
import type { CategoryDistributionItem, MovementDayPoint } from './analytics-engine.utils';
import type { PartStockSummary, StockHealthLevel } from './stock-engine.utils';

export interface ChartSeriesBundle {
  labels: string[];
  datasets: {
    label: string;
    data: number[];
    backgroundColor: string | string[];
    borderColor?: string | string[];
    borderWidth?: number;
    borderRadius?: number;
  }[];
}

export interface ProductInspectLocationRow {
  locationId: string;
  locationPath: string;
  quantity: number;
  reservedQty: number;
  availableQty: number;
}

export interface ProductInspectModel {
  part: StokKarti;
  summary: PartStockSummary;
  locations: ProductInspectLocationRow[];
  recentSlips: StokHareketi[];
  recentLedger: InventoryLedgerEntry[];
}

export interface StockStatusVisualMeta {
  label: string;
  textClass: string;
  surfaceClass: string;
  pillClass: string;
  barClass: string;
}

export function getStockHealthMeta(health: StockHealthLevel): StockStatusVisualMeta {
  switch (health) {
    case 'out':
      return { label: 'Tükendi', textClass: 'text-rose-700', surfaceClass: 'bg-rose-50 border-rose-200', pillClass: 'bg-rose-50 text-rose-700 border border-rose-200/80', barClass: 'bg-rose-600' };
    case 'critical':
      return { label: 'Kritik', textClass: 'text-orange-700', surfaceClass: 'bg-orange-50 border-orange-200', pillClass: 'bg-orange-50 text-orange-700 border border-orange-200/80', barClass: 'bg-orange-600' };
    case 'warning':
      return { label: 'Uyarı', textClass: 'text-amber-700', surfaceClass: 'bg-amber-50 border-amber-200', pillClass: 'bg-amber-50 text-amber-700 border border-amber-200/80', barClass: 'bg-amber-500' };
    case 'excess':
      return { label: 'Fazla', textClass: 'text-slate-700', surfaceClass: 'bg-slate-100 border-slate-200', pillClass: 'bg-slate-100 text-slate-700 border border-slate-200', barClass: 'bg-slate-500' };
    default:
      return { label: 'Sağlıklı', textClass: 'text-emerald-700', surfaceClass: 'bg-emerald-50 border-emerald-200', pillClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80', barClass: 'bg-emerald-600' };
  }
}

export function getMovementTypeTone(type: StokHareketi['type']): { label: string; textClass: string; borderClass: string } {
  switch (type) {
    case 'Giriş':
      return { label: 'Giriş', textClass: 'text-emerald-700', borderClass: 'border-emerald-200 bg-emerald-50/70' };
    case 'Çıkış':
      return { label: 'Çıkış', textClass: 'text-zinc-800', borderClass: 'border-zinc-200 bg-zinc-100' };
    case 'Transfer':
      return { label: 'Transfer', textClass: 'text-blue-700', borderClass: 'border-blue-200 bg-blue-50/70' };
    case 'Fire/Hurda':
      return { label: 'Fire / Hurda', textClass: 'text-amber-700', borderClass: 'border-amber-200 bg-amber-50/70' };
    case 'İade':
      return { label: 'İade', textClass: 'text-rose-700', borderClass: 'border-rose-200 bg-rose-50/70' };
    case 'Düzeltme':
      return { label: 'Düzeltme', textClass: 'text-indigo-700', borderClass: 'border-indigo-200 bg-indigo-50/70' };
  }
}

export function buildHealthChartDataset(dist: { out: number; critical: number; warning: number; healthy: number; excess: number }): ChartSeriesBundle {
  return {
    labels: ['Tükendi', 'Kritik', 'Uyarı', 'Sağlıklı', 'Fazla'],
    datasets: [
      {
        label: 'SKU Adedi',
        data: [dist.out, dist.critical, dist.warning, dist.healthy, dist.excess],
        backgroundColor: ['#e11d48', '#dc2626', '#d97706', '#059669', '#52525b'],
        borderWidth: 0
      }
    ]
  };
}

export function buildMovementChartDataset(timeline: MovementDayPoint[]): ChartSeriesBundle {
  const sliced = timeline.slice(-14);
  return {
    labels: sliced.map(p => p.date.slice(5)),
    datasets: [
      { label: 'Giriş', data: sliced.map(p => p.inQty), backgroundColor: '#059669', borderRadius: 4 },
      { label: 'Çıkış', data: sliced.map(p => p.outQty), backgroundColor: '#dc2626', borderRadius: 4 }
    ]
  };
}

export function buildCategoryValueChartDataset(
  categories: CategoryDistributionItem[],
  limit = 6
): ChartSeriesBundle & { metricKind: 'value' | 'sku' } {
  const top = [...categories].sort((a, b) => b.totalValue - a.totalValue || b.skuCount - a.skuCount).slice(0, limit);
  const hasValue = top.some(c => Math.round(c.totalValue) > 0);
  return {
    metricKind: hasValue ? 'value' : 'sku',
    labels: top.map(c => c.category),
    datasets: [
      {
        label: hasValue ? 'Envanter Değeri (₺)' : 'Kategori SKU Adedi',
        data: top.map(c => (hasValue ? Math.round(c.totalValue) : c.skuCount)),
        backgroundColor: hasValue ? '#18181b' : 'var(--pp-sapphire-500)',
        borderRadius: 4
      }
    ]
  };
}

export function buildProductInspectModel(
  part: StokKarti,
  summary: PartStockSummary,
  stockItems: StockItem[],
  locationMap: Map<string, string>,
  slips: StokHareketi[],
  ledger: InventoryLedgerEntry[]
): ProductInspectModel {
  const locations = stockItems
    .filter(s => s.partId === part.id || s.productCode === part.productCode)
    .map(s => ({
      locationId: s.locationId,
      locationPath: locationMap.get(s.locationId) || s.locationId,
      quantity: s.quantity,
      reservedQty: s.reservedQty,
      availableQty: Math.max(0, s.quantity - s.reservedQty)
    }));

  const recentSlips = slips
    .filter(m => m.productCode === part.productCode)
    .slice(0, 6);

  const recentLedger = ledger
    .filter(l => l.productCode === part.productCode || l.partId === part.id)
    .slice(0, 6);

  return { part, summary, locations, recentSlips, recentLedger };
}
