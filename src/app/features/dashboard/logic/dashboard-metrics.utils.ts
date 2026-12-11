import type {
  CategorySpendPoint,
  MonthlyTrendPoint
} from '../../../core/charts/dashboard-charts.utils';
import {
  convertToTry,
  getItemDiscountedTotal,
  getItemReceivedQty,
  getOrderStatus,
  isOrderFullyDelivered
} from '../../../core/domain';
import { getOrderTotalWithVat } from '../../../core/domain/order-summary.utils';
import type { Cari, Requisition, Siparis, StokKarti, SubcontractingWork } from '../../../models';

export interface OverdueSubcontractingItem { work: SubcontractingWork; diffDays: number; }
export interface DashboardCariVolume { name: string; volume: number; count: number; }
export interface DashboardMetrics {
  totalValueTry: number; totalValueUsd: number; totalValueEur: number;
  activeOrdersCount: number; fulfillmentRate: number; totalCount: number;
}
export interface DashboardStats {
  activeTotalTry: number; completedTotalTry: number; criticalStocks: number;
  fulfillmentRatio: number; cariVolumes: DashboardCariVolume[]; pendingRequisitions: number;
  activeOrdersCount: number; completedOrdersCount: number; totalReceivable: number;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function computeMonthlyTrends(
  allOrders: Siparis[],
  months = 6,
  now: Date = new Date()
): MonthlyTrendPoint[] {
  const orders = allOrders.filter(o => !o.cancelled);
  const trends: MonthlyTrendPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = d.toLocaleDateString('tr-TR', { month: 'short' });
    const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const total = orders
      .filter(o => (o.date || '').startsWith(yearMonth))
      .reduce((sum, o) => sum + convertToTry(getOrderTotalWithVat(o), o.currency), 0);
    trends.push({ month, total });
  }
  return trends;
}

export function computeCategorySpending(
  allOrders: Siparis[],
  stokKartlari: StokKarti[]
): CategorySpendPoint[] {
  const spending: Record<string, number> = {};
  for (const o of allOrders) {
    if (o.cancelled) continue;
    for (const it of o.items || []) {
      const cat = stokKartlari.find(s => s.productCode === it.productCode)?.category || 'Diğer';
      spending[cat] = (spending[cat] || 0) + convertToTry(getItemDiscountedTotal(it), o.currency);
    }
  }
  return Object.entries(spending)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

export function computeOverdueSubcontractingWorks(
  works: SubcontractingWork[],
  now: Date = new Date()
): OverdueSubcontractingItem[] {
  const out: OverdueSubcontractingItem[] = [];
  for (const work of works) {
    if (work.status === 'TESLİM ALINDI' || work.status === 'İPTAL' || !work.sentDate) continue;
    const sentDate = new Date(work.sentDate);
    if (isNaN(sentDate.getTime())) continue;
    const diffDays = Math.floor((now.getTime() - sentDate.getTime()) / MS_PER_DAY);
    if (diffDays >= 7) out.push({ work, diffDays });
  }
  return out;
}

export function computeDashboardMetrics(orders: Siparis[]): DashboardMetrics {
  let totalValueTry = 0;
  let totalValueUsd = 0;
  let totalValueEur = 0;
  let activeOrdersCount = 0;
  let totalOrderedItems = 0;
  let totalReceivedItems = 0;

  for (const ord of orders) {
    const status = getOrderStatus(ord);
    if (status !== 'Tamamlandı' && status !== 'İptal') activeOrdersCount++;
    const value = getOrderTotalWithVat(ord);
    if (ord.currency === '₺') totalValueTry += value;
    else if (ord.currency === '$') totalValueUsd += value;
    else if (ord.currency === '€') totalValueEur += value;

    for (const item of ord.items) {
      totalOrderedItems += item.quantity;
      totalReceivedItems += getItemReceivedQty(item);
    }
  }

  const fulfillmentRate = totalOrderedItems > 0 ? Math.round((totalReceivedItems / totalOrderedItems) * 100) : 0;
  return { totalValueTry, totalValueUsd, totalValueEur, activeOrdersCount, fulfillmentRate, totalCount: orders.length };
}

export function computeDashboardStats(
  allOrders: Siparis[],
  stoklar: { isCritical: boolean }[],
  cariler: Cari[],
  requisitions: Requisition[],
  cariStatements: { totalBalance: number }[]
): DashboardStats {
  const orders = allOrders.filter(o => !o.cancelled);
  const active = orders.filter(o => !isOrderFullyDelivered(o));
  const completed = orders.filter(o => isOrderFullyDelivered(o));
  const sumTry = (list: Siparis[]) => list.reduce((s, o) => s + convertToTry(getOrderTotalWithVat(o), o.currency), 0);

  let totalItemsQty = 0;
  let totalDeliveredQty = 0;
  for (const o of active) {
    for (const item of o.items) {
      totalItemsQty += item.quantity;
      totalDeliveredQty += getItemReceivedQty(item);
    }
  }
  const ratio = totalItemsQty > 0 ? Math.min(100, (totalDeliveredQty / totalItemsQty) * 100) : 100;
  const cariVolumes = cariler
    .map(c => {
      const cOrders = orders.filter(o => o.cariId === c.id);
      return { name: c.name, volume: sumTry(cOrders), count: cOrders.length };
    })
    .sort((a, b) => b.volume - a.volume);

  return {
    activeTotalTry: sumTry(active),
    completedTotalTry: sumTry(completed),
    criticalStocks: stoklar.filter(s => s.isCritical).length,
    fulfillmentRatio: Math.round(ratio),
    cariVolumes,
    pendingRequisitions: requisitions.filter(r => r.status === 'Beklemede').length,
    activeOrdersCount: active.length,
    completedOrdersCount: completed.length,
    totalReceivable: cariStatements.reduce((sum, s) => sum + s.totalBalance, 0)
  };
}
