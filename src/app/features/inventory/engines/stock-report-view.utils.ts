import type { InventoryLedgerEntry, StokKarti } from '../../../models';
import type { CategoryDistributionItem, InventoryAnalyticsReport, MovementDayPoint } from './analytics-engine.utils';
import type { PartStockSummary } from './stock-engine.utils';
import type { WarehouseUtilizationSummary } from './warehouse-engine.utils';

export type ReportTemplateId = 'all' | 'abc' | 'turnover' | 'critical' | 'warehouse';

export interface ReportTemplateMeta {
  id: Exclude<ReportTemplateId, 'all'>;
  title: string;
  icon: string;
  scope: string;
  usageLabel: string;
}

export const STOCK_REPORT_TEMPLATES: readonly ReportTemplateMeta[] = [
  { id: 'abc', title: 'ABC Analizi Şablonu', icon: 'pie_chart', scope: 'Değer & Hacim Kırılımı', usageLabel: 'Dönemsel Özet Stok' },
  { id: 'turnover', title: 'Stok Devir Hızı Şablonu', icon: 'trending_up', scope: 'Tüketim & Hareket Hızı', usageLabel: 'Hızlı Tüketim Analizi' },
  { id: 'critical', title: 'Kritik Stok & Tedarik Tahmini', icon: 'warning_amber', scope: 'Emniyet Altı & Acil SKU', usageLabel: 'Tedarik Planlama' },
  { id: 'warehouse', title: 'Depo Doluluk & Maliyet Raporu', icon: 'warehouse', scope: 'Depo Dağılım & Kapasite', usageLabel: 'Maliyet & Raf Analizi' }
];

export interface TopStockBarRow {
  partId: string;
  productCode: string;
  productName: string;
  displayValue: string;
  barPct: number;
  colorClass: string;
}

export interface WarehouseShareRow {
  warehouseId: string;
  name: string;
  code: string;
  totalQty: number;
  sharePct: number;
  utilizationPct: number;
  colorClass: string;
}

const BAR_COLORS = ['bg-blue-500', 'bg-emerald-500', 'bg-violet-500', 'bg-amber-400', 'bg-slate-400'];

export function buildTopStockBarRows(summaries: PartStockSummary[], query = ''): TopStockBarRow[] {
  const q = query.trim().toLowerCase();
  const filtered = q ? summaries.filter(s => s.productName.toLowerCase().includes(q) || s.productCode.toLowerCase().includes(q)) : summaries;
  const hasValues = filtered.some(s => s.totalValue > 0);
  const sorted = [...filtered]
    .sort((a, b) => hasValues ? (b.totalValue - a.totalValue) : (b.onHand - a.onHand))
    .slice(0, 5);
  const maxMetric = Math.max(...sorted.map(s => hasValues ? s.totalValue : s.onHand), 1);
  return sorted.map((s, idx) => {
    const metric = hasValues ? s.totalValue : s.onHand;
    return {
      partId: s.partId,
      productCode: s.productCode,
      productName: s.productName,
      displayValue: hasValues ? `${Math.round(s.totalValue).toLocaleString('tr-TR')} ₺` : `${s.onHand.toLocaleString('tr-TR')} Ad`,
      barPct: metric > 0 ? Math.max(8, Math.round((metric / maxMetric) * 100)) : 4,
      colorClass: BAR_COLORS[idx % BAR_COLORS.length]
    };
  });
}

export function buildWarehouseShareRows(utils: WarehouseUtilizationSummary[]): WarehouseShareRow[] {
  const totalQty = utils.reduce((sum, u) => sum + Math.max(0, u.totalQty), 0);
  return utils.map((u, idx) => ({
    warehouseId: u.warehouse.id,
    name: u.warehouse.name,
    code: u.warehouse.code,
    totalQty: u.totalQty,
    sharePct: totalQty > 0 ? Math.round((u.totalQty / totalQty) * 100) : u.utilizationPct,
    utilizationPct: u.utilizationPct,
    colorClass: BAR_COLORS[idx % BAR_COLORS.length]
  }));
}

export function computeConsumptionGaugeMeta(report: InventoryAnalyticsReport, summaries: PartStockSummary[]) {
  const totalOut = report.totalOutPeriod;
  const totalUnits = Math.max(1, summaries.reduce((s, x) => s + Math.max(0, x.onHand), 0));
  const turnoverPct = Math.min(100, Math.round((totalOut / totalUnits) * 100));
  const peak = [...report.movementTimeline].sort((a, b) => b.outQty - a.outQty)[0];
  const peakLabel = peak && peak.outQty > 0 ? `${peak.date.slice(8, 10)}.${peak.date.slice(5, 7)} (${peak.outQty})` : 'Hareket yok';
  const angleDeg = -90 + Math.round((turnoverPct / 100) * 180);
  return { totalOut, turnoverPct, peakLabel, angleDeg };
}

export function buildMonthlyBalanceLineData(timeline: MovementDayPoint[]) {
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
      { label: 'Giriş', data: series.map(p => p.inQty), borderColor: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.1)', borderWidth: 2, tension: 0.42, fill: true, pointRadius: 0 },
      { label: 'Çıkış', data: series.map(p => p.outQty), borderColor: '#f97316', backgroundColor: 'rgba(249, 115, 22, 0.08)', borderWidth: 2, tension: 0.42, fill: true, pointRadius: 0 }
    ]
  };
}

export function buildCategoryShareSummary(categories: CategoryDistributionItem[]) {
  const palette = ['var(--pp-amber-500)', '#0d9488', '#3b82f6', '#94a3b8'];
  const totalSku = Math.max(1, categories.reduce((s, c) => s + c.skuCount, 0));
  const sorted = [...categories].sort((a, b) => b.totalValue - a.totalValue || b.skuCount - a.skuCount);
  const top = sorted.slice(0, 3);
  const rest = sorted.slice(3);
  const items = top.map((c, i) => ({
    label: c.category,
    pct: c.sharePct > 0 ? c.sharePct : Math.round((c.skuCount / totalSku) * 100),
    value: c.totalValue > 0 ? c.totalValue : c.skuCount,
    color: palette[i]
  }));
  if (rest.length > 0) {
    const restVal = rest.reduce((s, c) => s + (c.totalValue > 0 ? c.totalValue : c.skuCount), 0);
    const restPct = Math.max(0, 100 - items.reduce((s, x) => s + x.pct, 0));
    items.push({ label: 'Diğer', pct: restPct, value: restVal, color: palette[3] });
  }
  return items;
}

export function buildStockReportCsv(
  template: ReportTemplateId,
  parts: StokKarti[],
  summaries: PartStockSummary[],
  ledger: InventoryLedgerEntry[],
  warehouses: WarehouseUtilizationSummary[]
): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows: string[][] = [];
  if (template === 'warehouse') {
    rows.push(['Depo Kodu', 'Depo Adı', 'Toplam Miktar', 'Kapasite', 'Doluluk (%)', 'Değer (₺)']);
    for (const w of warehouses) {
      rows.push([w.warehouse.code, w.warehouse.name, String(w.totalQty), String(w.warehouse.totalCapacity), String(w.utilizationPct), w.totalValue.toFixed(2)]);
    }
  } else if (template === 'turnover') {
    rows.push(['Tarih', 'İşlem Türü', 'Stok Kodu', 'Ürün Adı', 'Miktar Değişimi', 'Önceki', 'Sonraki']);
    for (const l of ledger.slice(0, 200)) {
      rows.push([l.timestamp.slice(0, 10), l.operationType, l.productCode, l.productName, String(l.quantityDelta), String(l.previousQty), String(l.resultingQty)]);
    }
  } else {
    const target = template === 'critical' ? summaries.filter(s => s.health === 'out' || s.health === 'critical') : summaries;
    const catMap = new Map(parts.map(p => [p.id, p.category || 'Genel']));
    rows.push(['Stok Kodu', 'Ürün Adı', 'Kategori', 'Mevcut', 'Kullanılabilir', 'Emniyet', 'Durum', 'Değer (₺)']);
    for (const s of target) {
      rows.push([s.productCode, s.productName, catMap.get(s.partId) || 'Genel', String(s.onHand), String(s.available), String(s.safetyStock), s.health, s.totalValue.toFixed(2)]);
    }
  }
  return '\uFEFF' + rows.map(r => r.map(esc).join(';')).join('\n');
}
