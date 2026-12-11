import type { InventoryDomainEvent, InventoryLedgerEntry, StokKarti } from '../../../models';
import type { MovementDayPoint } from './analytics-engine.utils';
import type { PartStockSummary } from './stock-engine.utils';

export interface CriticalForecastRow {
  partId: string;
  productCode: string;
  productName: string;
  unit: string;
  available: number;
  safetyStock: number;
  incoming: number;
  depletionLabel: string;
  isUrgent: boolean;
  sparkPath: string;
  sparkTone: 'rose' | 'emerald';
}

export interface EventStreamVisualMeta {
  initials: string;
  badgeLabel: string;
  badgeClass: string;
  avatarClass: string;
  timeLabel: string;
}

export function formatCompactTry(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}M ₺`;
  if (abs >= 100_000) return `${Math.round(value / 1_000).toLocaleString('tr-TR')}K ₺`;
  return `${Math.round(value).toLocaleString('tr-TR')} ₺`;
}

export function computeHealthSharePct(dist: { out: number; critical: number; warning: number; healthy: number; excess: number }): number {
  const total = dist.out + dist.critical + dist.warning + dist.healthy + dist.excess;
  if (total === 0) return 100;
  return Math.round(((dist.healthy + dist.excess) / total) * 100);
}

export function buildSmoothSparklinePath(values: number[], width = 84, height = 30): string {
  const series = values.length >= 2 ? values : [0, values[0] ?? 0, values[0] ?? 0];
  const min = Math.min(...series);
  const max = Math.max(...series);
  if (max === min) {
    const midY = Math.round((height / 2) * 10) / 10;
    return `M 0 ${midY} L ${width} ${midY}`;
  }
  const span = max - min;
  const padY = 4;
  const usableH = height - padY * 2;
  const pts = series.map((v, idx) => ({
    x: Math.round((idx / (series.length - 1)) * width * 10) / 10,
    y: Math.round((height - padY - ((v - min) / span) * usableH) * 10) / 10
  }));
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const midX = Math.round(((pts[i - 1].x + pts[i].x) / 2) * 10) / 10;
    d += ` C ${midX} ${pts[i - 1].y}, ${midX} ${pts[i].y}, ${pts[i].x} ${pts[i].y}`;
  }
  return d;
}

export function buildThirtyDayVolumeChartData(timeline: MovementDayPoint[]) {
  let series = timeline.slice(-30);
  if (series.length > 0 && series.length < 14) {
    const byDate = new Map(series.map(p => [p.date, p]));
    const endMs = Date.parse(series[series.length - 1].date) || Date.now();
    const padded: MovementDayPoint[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(endMs - i * 86400000).toISOString().slice(0, 10);
      padded.push(byDate.get(d) || { date: d, inQty: 0, outQty: 0, netQty: 0 });
    }
    series = padded;
  }
  return {
    labels: series.map(p => `${p.date.slice(8, 10)}-${p.date.slice(5, 7)}`),
    datasets: [
      { type: 'bar' as const, label: 'Giriş', data: series.map(p => p.inQty), backgroundColor: '#6ee7b7', borderRadius: 4, barPercentage: 0.72, maxBarThickness: 16 },
      { type: 'bar' as const, label: 'Çıkış', data: series.map(p => p.outQty), backgroundColor: '#fda4af', borderRadius: 4, barPercentage: 0.72, maxBarThickness: 16 },
      {
        type: 'line' as const, label: 'Net Hacim',
        data: series.map(p => p.inQty + p.outQty),
        borderColor: '#64748b', backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderWidth: 2, tension: 0.42, fill: true, pointRadius: 0, pointHoverRadius: 4
      }
    ]
  };
}

export function buildCriticalForecastRows(
  summaries: PartStockSummary[],
  parts: StokKarti[],
  ledger: InventoryLedgerEntry[],
  limit = 6
): CriticalForecastRow[] {
  const partMap = new Map(parts.map(p => [p.id, p]));
  const outByCode = new Map<string, number[]>();
  for (const e of ledger) {
    if (e.operationType === 'ISSUE' || (e.operationType === 'ADJUST' && e.quantityDelta < 0)) {
      const list = outByCode.get(e.productCode) || [];
      list.push(Math.abs(e.quantityDelta));
      outByCode.set(e.productCode, list);
    }
  }
  return summaries.slice(0, limit).map(s => {
    const unit = partMap.get(s.partId)?.unit || 'Adet';
    const outs = outByCode.get(s.productCode) || [];
    const totalOut = outs.reduce((acc, n) => acc + n, 0);
    const dailyRate = totalOut > 0 ? totalOut / 30 : 0;
    const estDays = s.available <= 0 ? 0 : dailyRate > 0 ? Math.max(1, Math.round(s.available / dailyRate)) : null;
    const depletionLabel = s.available <= 0
      ? 'Tükendi (Kritik)'
      : estDays !== null
        ? `${estDays} Gün${estDays <= 5 ? ' (Kritik)' : ''}`
        : `Emniyet Altı (%${s.safetyStock > 0 ? Math.round((s.available / s.safetyStock) * 100) : 0})`;
    const series = outs.length >= 2 ? [...outs.slice(0, 5).reverse(), s.available] : [s.safetyStock, Math.max(0, s.safetyStock - s.available), s.available];
    return {
      partId: s.partId,
      productCode: s.productCode,
      productName: s.productName,
      unit,
      available: s.available,
      safetyStock: s.safetyStock,
      incoming: s.incoming,
      depletionLabel,
      isUrgent: s.available <= 0 || (estDays !== null && estDays <= 5),
      sparkPath: buildSmoothSparklinePath(series, 64, 22),
      sparkTone: s.incoming > 0 ? 'emerald' : 'rose'
    };
  });
}

export function mapEventStreamMeta(ev: InventoryDomainEvent): EventStreamVisualMeta {
  const parts = (ev.actor || 'Sistem').trim().split(/\s+/);
  const initials = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : parts[0].slice(0, 2).toUpperCase();
  const timeLabel = ev.timestamp.length >= 16 ? ev.timestamp.slice(11, 16) : ev.timestamp;
  switch (ev.type) {
    case 'StockReceived':
    case 'PurchaseCreated':
      return { initials, badgeLabel: 'Tamamlandı', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200', avatarClass: 'bg-emerald-100 text-emerald-800', timeLabel };
    case 'StockIssued':
      return { initials, badgeLabel: 'Sarf', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200', avatarClass: 'bg-rose-100 text-rose-800', timeLabel };
    case 'StockAdjusted':
    case 'InventoryReconciled':
      return { initials, badgeLabel: 'Düzeltme', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200', avatarClass: 'bg-sky-100 text-sky-800', timeLabel };
    case 'StockTransferred':
      return { initials, badgeLabel: 'Transfer', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200', avatarClass: 'bg-indigo-100 text-indigo-800', timeLabel };
    case 'StockThresholdReached':
      return { initials, badgeLabel: 'Kritik', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200', avatarClass: 'bg-amber-100 text-amber-900', timeLabel };
    default:
      return { initials, badgeLabel: 'Güncelleme', badgeClass: 'bg-violet-50 text-violet-700 border-violet-200', avatarClass: 'bg-violet-100 text-violet-800', timeLabel };
  }
}
