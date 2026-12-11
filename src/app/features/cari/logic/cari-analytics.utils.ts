import { computeVendorKpis } from '../../../core/domain/vendor-kpi.utils';
import {
  wasmComputeCariReportingSummary,
  wasmComputeVendorSummary
} from '../../../core/wasm/wasm-cari-purchasing';
import type { CariActivityItem } from './cari-activities.utils';

export type VendorKpiItem = ReturnType<typeof computeVendorKpis>[number];

export interface CariReportingSummary {
  totalDebit: number;
  totalCredit: number;
  netBalance: number;
  overdueCount: number;
  upcomingCount: number;
  overdueTotal: number;
  upcomingTotal: number;
}

export interface CariTrendPoint {
  month: string;
  debit: number;
  credit: number;
}

export interface CariAnalizSummary {
  totalCount: number;
  avgOtif: number;
  avgDelay: number;
  totalSpend: number;
  dependencyRatio: number;
  lowPerfVendors: VendorKpiItem[];
}

export function getSevenDaysIsoDate(referenceDate: Date = new Date()): string {
  const future = new Date(referenceDate.getTime());
  future.setDate(future.getDate() + 7);
  return future.toISOString().split('T')[0];
}

export function computeCariReportingSummary(
  activities: CariActivityItem[],
  today: string,
  sevenDaysStr: string
): CariReportingSummary {
  const debits = activities.map(a => a.debit || 0);
  const credits = activities.map(a => a.credit || 0);
  const dueFlags = activities.map(a => {
    const dueDate = a.dueDate || a.date;
    if (dueDate < today) return 1;
    if (dueDate > today && dueDate <= sevenDaysStr) return 2;
    return 0;
  });
  const wasmRes = wasmComputeCariReportingSummary(debits, credits, dueFlags);
  if (wasmRes !== null) return wasmRes;

  let totalDebit = 0;
  let totalCredit = 0;
  let overdueCount = 0;
  let upcomingCount = 0;
  let overdueTotal = 0;
  let upcomingTotal = 0;
  for (let i = 0; i < activities.length; i++) {
    totalDebit += debits[i];
    totalCredit += credits[i];
    if (dueFlags[i] === 1) {
      overdueCount++;
      if (credits[i] > 0) overdueTotal += credits[i];
      if (debits[i] > 0) overdueTotal -= debits[i];
    } else if (dueFlags[i] === 2) {
      upcomingCount++;
      if (credits[i] > 0) upcomingTotal += credits[i];
      if (debits[i] > 0) upcomingTotal -= debits[i];
    }
  }
  return {
    totalDebit,
    totalCredit,
    netBalance: totalCredit - totalDebit,
    overdueCount,
    upcomingCount,
    overdueTotal: Math.abs(overdueTotal),
    upcomingTotal: Math.abs(upcomingTotal)
  };
}

export function computeCariTrendAnalysis(activities: CariActivityItem[]): CariTrendPoint[] {
  const groups: Record<string, CariTrendPoint> = {};
  const sorted = [...activities].sort((a, b) => a.date.localeCompare(b.date));
  for (const a of sorted) {
    const monthStr = a.date.slice(0, 7);
    if (!groups[monthStr]) groups[monthStr] = { month: monthStr, debit: 0, credit: 0 };
    groups[monthStr].debit += a.debit || 0;
    groups[monthStr].credit += a.credit || 0;
  }
  return Object.values(groups).sort((a, b) => a.month.localeCompare(b.month));
}

export function computeCariAnalizSummary(kpis: VendorKpiItem[]): CariAnalizSummary {
  const lowPerfVendors = kpis.filter(k => k.otifScore < 75);
  const wasmRes = wasmComputeVendorSummary(
    kpis.map(k => k.otifScore),
    kpis.map(k => k.avgDelay),
    kpis.map(k => k.totalSpend)
  );
  if (wasmRes !== null) {
    return {
      totalCount: wasmRes.totalCount,
      avgOtif: wasmRes.avgOtif,
      avgDelay: wasmRes.avgDelay,
      totalSpend: wasmRes.totalSpend,
      dependencyRatio: wasmRes.dependencyRatio,
      lowPerfVendors
    };
  }
  const totalCount = kpis.length;
  const totalOtif = kpis.reduce((sum, k) => sum + k.otifScore, 0);
  const totalDelay = kpis.reduce((sum, k) => sum + k.avgDelay, 0);
  const totalSpend = kpis.reduce((sum, k) => sum + k.totalSpend, 0);
  const topTwo = (kpis[0]?.totalSpend || 0) + (kpis[1]?.totalSpend || 0);
  return {
    totalCount,
    avgOtif: totalCount > 0 ? Math.round(totalOtif / totalCount) : 100,
    avgDelay: totalCount > 0 ? Math.round(totalDelay / totalCount) : 0,
    totalSpend,
    dependencyRatio: totalSpend > 0 ? Math.round((topTwo / totalSpend) * 100) : 0,
    lowPerfVendors
  };
}
