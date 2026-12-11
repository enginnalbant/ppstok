import type {
  InventoryLedgerEntry, Siparis, StockItem, StockLocation, StokKarti, SupplierPart, Warehouse
} from '../../../models';
import { computePartStockSummary } from './stock-engine.utils';
import { computeWarehouseUtilization } from './warehouse-engine.utils';

export interface CategoryDistributionItem {
  category: string;
  skuCount: number;
  totalQty: number;
  totalValue: number;
  sharePct: number;
}

export interface MovementDayPoint {
  date: string;
  inQty: number;
  outQty: number;
  netQty: number;
}

export interface InventoryAnalyticsReport {
  rangeDays: number;
  totalSkuCount: number;
  totalUnits: number;
  totalValue: number;
  totalInPeriod: number;
  totalOutPeriod: number;
  categoryDistribution: CategoryDistributionItem[];
  warehouseDistribution: { name: string; totalQty: number; totalValue: number; utilizationPct: number }[];
  movementTimeline: MovementDayPoint[];
  slowMovingParts: { productCode: string; productName: string; onHand: number; value: number }[];
  priceTrendPoints: { date: string; avgPrice: number; sampleCount: number }[];
}

export function computeInventoryAnalyticsReport(
  parts: StokKarti[],
  stockItems: StockItem[],
  warehouses: Warehouse[],
  locations: StockLocation[],
  ledger: InventoryLedgerEntry[],
  orders: Siparis[],
  supplierParts: SupplierPart[],
  rangeDays: number,
  nowMs = Date.now()
): InventoryAnalyticsReport {
  const activeParts = parts.filter(p => !p.archived);
  const summaries = activeParts.map(p => computePartStockSummary(p, stockItems, orders));
  const totalUnits = summaries.reduce((s, x) => s + Math.max(0, x.onHand), 0);
  const totalValue = summaries.reduce((s, x) => s + x.totalValue, 0);
  const cutoffIso = rangeDays > 0 ? new Date(nowMs - rangeDays * 86400000).toISOString().slice(0, 10) : '';
  const periodLedger = cutoffIso ? ledger.filter(l => l.timestamp.slice(0, 10) >= cutoffIso) : ledger;

  let totalInPeriod = 0;
  let totalOutPeriod = 0;
  const dayMap = new Map<string, MovementDayPoint>();
  const movedCodes = new Set<string>();

  for (const e of periodLedger) {
    const d = e.timestamp.slice(0, 10);
    const pt = dayMap.get(d) || { date: d, inQty: 0, outQty: 0, netQty: 0 };
    if (e.operationType === 'RECEIVE' || (e.operationType === 'ADJUST' && e.quantityDelta > 0)) {
      const q = Math.abs(e.quantityDelta);
      pt.inQty += q;
      totalInPeriod += q;
    } else if (e.operationType === 'ISSUE' || (e.operationType === 'ADJUST' && e.quantityDelta < 0)) {
      const q = Math.abs(e.quantityDelta);
      pt.outQty += q;
      totalOutPeriod += q;
      movedCodes.add(e.productCode);
    }
    pt.netQty = pt.inQty - pt.outQty;
    dayMap.set(d, pt);
  }

  const catMap = new Map<string, { skuCount: number; totalQty: number; totalValue: number }>();
  activeParts.forEach((p, idx) => {
    const sum = summaries[idx];
    const cat = p.category?.trim() || 'Genel';
    const curr = catMap.get(cat) || { skuCount: 0, totalQty: 0, totalValue: 0 };
    curr.skuCount += 1;
    curr.totalQty += Math.max(0, sum.onHand);
    curr.totalValue += sum.totalValue;
    catMap.set(cat, curr);
  });

  const categoryDistribution: CategoryDistributionItem[] = Array.from(catMap.entries())
    .map(([category, v]) => ({
      category,
      ...v,
      sharePct: totalValue > 0 ? Math.round((v.totalValue / totalValue) * 100) : totalUnits > 0 ? Math.round((v.totalQty / totalUnits) * 100) : 0
    }))
    .sort((a, b) => b.totalValue - a.totalValue || b.totalQty - a.totalQty);

  const warehouseDistribution = computeWarehouseUtilization(warehouses, locations, stockItems, activeParts).map(w => ({
    name: w.warehouse.name,
    totalQty: w.totalQty,
    totalValue: w.totalValue,
    utilizationPct: w.utilizationPct
  }));

  const slowMovingParts = summaries
    .filter(s => s.onHand > 0 && !movedCodes.has(s.productCode))
    .sort((a, b) => b.totalValue - a.totalValue || b.onHand - a.onHand)
    .slice(0, 10)
    .map(s => ({ productCode: s.productCode, productName: s.productName, onHand: s.onHand, value: s.totalValue }));

  const priceByMonth = new Map<string, { sum: number; count: number }>();
  const addPrice = (date: string, price: number) => {
    if (!date || price <= 0) return;
    const m = date.slice(0, 7);
    const curr = priceByMonth.get(m) || { sum: 0, count: 0 };
    curr.sum += price;
    curr.count += 1;
    priceByMonth.set(m, curr);
  };
  for (const ord of orders) if (!ord.cancelled) for (const it of ord.items || []) addPrice(ord.date, it.price);
  for (const sp of supplierParts) for (const pt of sp.priceHistory || []) addPrice(pt.date, pt.unitPrice);

  const priceTrendPoints = Array.from(priceByMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-8)
    .map(([date, v]) => ({ date, avgPrice: Math.round((v.sum / v.count) * 100) / 100, sampleCount: v.count }));

  return {
    rangeDays,
    totalSkuCount: activeParts.length,
    totalUnits,
    totalValue,
    totalInPeriod,
    totalOutPeriod,
    categoryDistribution,
    warehouseDistribution,
    movementTimeline: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-Math.max(14, rangeDays)),
    slowMovingParts,
    priceTrendPoints
  };
}

export function buildAnalyticsCsv(report: InventoryAnalyticsReport): string {
  const rows = [
    ['Kategori', 'SKU Sayisi', 'Toplam Miktar', 'Toplam Deger', 'Pay (%)'],
    ...report.categoryDistribution.map(c => [c.category, String(c.skuCount), String(c.totalQty), c.totalValue.toFixed(2), String(c.sharePct)])
  ];
  return rows.map(r => r.map(v => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
}
