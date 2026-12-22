import type {
  InventoryLedgerEntry, PurchaseQuotationComparison, StokKarti, SupplierPart
} from '../../../models';
import type { StockTrendPoint } from '../../../core/domain/stock-analytics.utils';
import { buildSmoothSparklinePath, formatCompactTry } from './overview-metrics.utils';
import { evaluateQuotationComparison, type PurchaseRequirementSuggestion } from './purchasing-engine.utils';
import type { PartStockSummary } from './stock-engine.utils';

export type AnalysisModelTemplateId = 'all' | 'forecast' | 'abc_xyz' | 'eoq' | 'lead_time' | 'rop' | 'aging';

export interface AnalysisTemplateCard {
  id: Exclude<AnalysisModelTemplateId, 'all'>;
  title: string;
  subtitle: string;
  icon: string;
  bgClass: string;
  iconClass: string;
}

export const ANALYSIS_TEMPLATE_CARDS: readonly AnalysisTemplateCard[] = [
  { id: 'forecast', title: 'Talep Tahmini & Sezonsallık', subtitle: 'Şablonu Aç', icon: 'smart_toy', bgClass: 'bg-indigo-50/70 border-indigo-200/70', iconClass: 'text-indigo-600' },
  { id: 'abc_xyz', title: 'ABC/XYZ Stok Matrisi', subtitle: 'Şablonu Aç', icon: 'bar_chart', bgClass: 'bg-violet-50/70 border-violet-200/70', iconClass: 'text-violet-600' },
  { id: 'eoq', title: 'EOQ Sipariş Optimizasyonu', subtitle: 'Şablonu Aç', icon: 'inventory_2', bgClass: 'bg-emerald-50/70 border-emerald-200/70', iconClass: 'text-emerald-600' },
  { id: 'lead_time', title: 'Tedarik Süresi & Lead Time', subtitle: 'Şablonu Aç', icon: 'bolt', bgClass: 'bg-amber-50/70 border-amber-200/70', iconClass: 'text-amber-600' },
  { id: 'rop', title: 'Emniyet Stoğu & ROP', subtitle: 'Şablonu Aç', icon: 'warning_amber', bgClass: 'bg-rose-50/70 border-rose-200/70', iconClass: 'text-rose-600' },
  { id: 'aging', title: 'Stok Devir & Eskime (Aging)', subtitle: 'Şablonu Aç', icon: 'autorenew', bgClass: 'bg-sky-50/70 border-sky-200/70', iconClass: 'text-sky-600' }
];

export interface EoqProposalRow {
  partId: string;
  productCode: string;
  productName: string;
  unit: string;
  analysisType: string;
  available: number;
  safetyStock: number;
  recommendedEoq: number;
  riskLabel: string;
  isUrgent: boolean;
  sparkPath: string;
  sparkTone: 'indigo' | 'rose';
}

export function computeOptimizationSavingsLabel(
  quotations: PurchaseQuotationComparison[],
  summaries: PartStockSummary[]
): string {
  const quoteSavings = quotations.reduce((sum, q) => sum + evaluateQuotationComparison(q).savingsVsHighest, 0);
  if (quoteSavings > 0) return formatCompactTry(quoteSavings);
  const excessValue = summaries
    .filter(s => s.health === 'excess' && s.maxStock > 0)
    .reduce((sum, s) => sum + Math.max(0, s.onHand - s.maxStock) * s.unitCost, 0);
  return formatCompactTry(excessValue);
}

export function computeTurnoverMultiplier(totalOutPeriod: number, totalUnits: number, rangeDays: number): string {
  if (totalUnits <= 0 || totalOutPeriod <= 0) return '0.0x';
  const days = rangeDays > 0 ? rangeDays : 30;
  const annualOut = (totalOutPeriod / days) * 365;
  return `${(Math.round((annualOut / totalUnits) * 10) / 10).toFixed(1)}x`;
}

export function computeAbcXyzSummary(summaries: PartStockSummary[]) {
  const total = Math.max(1, summaries.length);
  const ax = summaries.filter(s => s.health === 'healthy' || s.totalValue > 0).length;
  const cz = summaries.filter(s => s.health === 'out').length;
  const by = Math.max(0, total - ax - cz);
  const axPct = Math.round((ax / total) * 100);
  const byPct = Math.round((by / total) * 100);
  const czPct = Math.max(0, 100 - axPct - byPct);
  const efficiencyPct = Math.min(100, Math.round(((summaries.filter(s => s.health === 'healthy' || s.health === 'excess').length) / total) * 100));
  const dots = summaries.slice(0, 10).map((s, idx) => ({
    x: s.health === 'out' ? 22 + (idx % 3) * 14 : s.health === 'critical' ? 42 + (idx % 3) * 12 : 64 + (idx % 4) * 8,
    y: s.safetyStock > 0 ? Math.min(78, Math.max(16, 78 - Math.round((s.available / Math.max(1, s.safetyStock)) * 35) - (idx % 3) * 6)) : 48,
    color: s.health === 'out' || s.health === 'critical' ? 'var(--pp-violet-500)' : s.health === 'warning' ? 'var(--pp-amber-500)' : 'var(--pp-emerald-500)'
  }));
  return { axPct, byPct, czPct, efficiencyPct, dots };
}

export function buildMultiScenarioChartData(
  trend: StockTrendPoint[],
  opts: { showOptimistic: boolean; showPessimistic: boolean; showSeasonality: boolean }
) {
  const labels = trend.map(t => t.label.replace(' (Mevcut)', '').replace(' (Tahmin)', ' Tahmin'));
  const actualData = trend.map((t, idx) => (idx < 3 ? t.quantity : null));
  const baseForecast = trend.map((t, idx) => (idx >= 2 ? t.quantity : null));
  const optimistic = trend.map((t, idx) => (idx < 2 ? null : idx === 2 ? t.quantity : Math.round(t.quantity * 1.2)));
  const pessimistic = trend.map((t, idx) => (idx < 2 ? null : idx === 2 ? t.quantity : Math.round(t.quantity * 0.85)));
  const seasonality = trend.map((t, idx) => Math.max(0, Math.round(t.quantity * (0.45 + 0.15 * Math.sin(idx)))));

  const datasets: Record<string, unknown>[] = [
    { type: 'bar', label: 'Gerçekleşen Hacim', data: actualData, backgroundColor: 'rgba(129, 140, 248, 0.35)', borderRadius: 6, barPercentage: 0.45 },
    { type: 'line', label: 'Gerçekleşen Tüketim', data: actualData, borderColor: '#6366f1', backgroundColor: '#6366f1', borderWidth: 2.5, tension: 0.35, pointRadius: 4 },
    { type: 'line', label: 'Tahmin (Base)', data: baseForecast, borderColor: '#3b82f6', borderDash: [5, 5], borderWidth: 2, tension: 0.35, pointRadius: 3 }
  ];
  if (opts.showOptimistic) {
    datasets.push({ type: 'line', label: 'İyimser (+20%)', data: optimistic, borderColor: 'var(--pp-emerald-500)', borderWidth: 2, tension: 0.35, pointRadius: 3 });
  }
  if (opts.showPessimistic) {
    datasets.push({ type: 'line', label: 'Kötümser (-15%)', data: pessimistic, borderColor: 'var(--pp-rose-500)', borderWidth: 2, tension: 0.35, pointRadius: 3 });
  }
  if (opts.showSeasonality) {
    datasets.push({ type: 'line', label: 'Sezonsallık Dalgası', data: seasonality, borderColor: '#fb7185', backgroundColor: 'rgba(251, 113, 133, 0.12)', fill: true, borderWidth: 2, tension: 0.45, pointRadius: 2 });
  }
  return { labels, datasets };
}

export function buildEoqProposalRows(
  reqs: PurchaseRequirementSuggestion[],
  parts: StokKarti[],
  ledger: InventoryLedgerEntry[],
  supplierParts: SupplierPart[],
  template: AnalysisModelTemplateId,
  query = ''
): EoqProposalRow[] {
  const partMap = new Map(parts.map(p => [p.id, p]));
  const leadMap = new Map(supplierParts.map(sp => [sp.productCode, sp.leadTimeDays || 7]));
  const q = query.trim().toLowerCase();
  const filtered = q ? reqs.filter(r => r.productCode.toLowerCase().includes(q) || r.productName.toLowerCase().includes(q)) : reqs;
  const rows = filtered.slice(0, 8).map((r, idx) => {
    const outPts = ledger.filter(l => l.productCode === r.productCode && l.quantityDelta < 0).slice(0, 5).map(l => Math.abs(l.quantityDelta));
    const leadDays = leadMap.get(r.productCode);
    const analysisType = template === 'eoq' ? 'EOQ Optimizasyonu'
      : template === 'lead_time' ? `Tedarik (${leadDays ?? 7}g)`
      : idx % 3 === 0 ? 'Talep Tahmini' : idx % 3 === 1 ? 'Sezonsallık' : 'Tedarik Gecikmesi';
    const estDays = r.available <= 0 ? 0 : Math.max(1, Math.round(r.available / Math.max(1, (r.safetyStock || 10) / 15)));
    const riskLabel = r.available <= 0 ? 'Acil (0 Gün)' : `${estDays} Gün (${r.urgency})`;
    const isUrgent = r.urgency === 'Kritik' || r.available <= 0;
    return {
      partId: r.partId,
      productCode: r.productCode,
      productName: partMap.get(r.partId)?.productName || r.productName,
      unit: r.unit,
      analysisType,
      available: r.available,
      safetyStock: r.safetyStock,
      recommendedEoq: r.recommendedOrderQty,
      riskLabel,
      isUrgent,
      sparkPath: buildSmoothSparklinePath(outPts.length >= 2 ? outPts : [r.safetyStock, r.available, Math.max(1, r.recommendedOrderQty)], 60, 20),
      sparkTone: (isUrgent ? 'rose' : 'indigo') as 'rose' | 'indigo'
    };
  });
  return template === 'rop' ? rows.filter(r => r.available <= r.safetyStock) : rows;
}
