import type { PlannedOrder, Requisition, Siparis, StokHareketi, StokKarti } from '../../../models';
import { getItemReceivedQty, getItemRemainingQty } from '../../../core/domain/order-math.utils';
import { isOrderFullyDelivered } from '../../../core/domain/order-status.utils';
import { wasmComputeAggregateFulfillmentRatio } from '../../../core/wasm/wasm-analytics';
import { getWasmExports } from '../../../core/wasm/wasm-engine';

export interface StockIndicators {
  pendingReqQty: number;
  pendingReqCount: number;
  pendingReqs: Requisition[];
  plannedQty: number;
  plannedDetails: string[];
  pendingOrderQty: number;
  activeOrderDetails: string[];
  monthlyUsage: number;
  weeklyUsage: number;
  totalCoverage: number;
  isUnderSafety: boolean;
  shortageQty: number;
  totalPipelines: number;
  hasProcesses: boolean;
}

export interface StockIndicatorTarget {
  productName?: string;
  productCode?: string;
  unit?: string;
  currentStock?: number;
  initialQty?: number;
  safetyStock?: number;
}

export function computeStockIndicators(
  stock: StockIndicatorTarget | null | undefined,
  requisitions: Requisition[],
  plannedOrders: PlannedOrder[],
  siparisler: Siparis[],
  stokHareketleri: StokHareketi[]
): StockIndicators | null {
  if (!stock) return null;
  const name = (stock.productName || '').trim().toLowerCase();
  const code = (stock.productCode || '').trim().toUpperCase();

  const isMatch = (pName: string, pCode?: string) => {
    const checkName = (pName || '').trim().toLowerCase() === name;
    const checkCode = pCode && code ? (pCode || '').trim().toUpperCase() === code : false;
    return checkName || checkCode;
  };

  const pendingReqs = requisitions.filter(
    r => r.status === 'Beklemede' && isMatch(r.productName, r.productCode)
  );
  const pendingReqQty = pendingReqs.reduce((sum, r) => sum + r.quantity, 0);

  const activePlanned = plannedOrders.filter(p => p.stage !== 'Siparişe Dönüştürüldü');
  let plannedQty = 0;
  const plannedDetails: string[] = [];
  for (const pl of activePlanned) {
    const matchItems = (pl.items || []).filter(i => isMatch(i.productName, i.productCode));
    if (matchItems.length > 0) {
      const qty = matchItems.reduce((sum, i) => sum + i.quantity, 0);
      plannedQty += qty;
      plannedDetails.push(`Talep Plan: ${pl.title || 'Plan'} (${qty} ${stock.unit || 'Adet'} - ${pl.stage})`);
    }
  }

  const activeOrders = siparisler.filter(
    o => !o.cancelled && o.siparisDurumu !== 'Tamamlandı' && o.siparisDurumu !== 'İptal Edildi'
  );
  let pendingOrderQty = 0;
  const activeOrderDetails: string[] = [];
  for (const ord of activeOrders) {
    const matchItems = (ord.items || []).filter(i => isMatch(i.productName, i.productCode));
    if (matchItems.length > 0) {
      const remaining = matchItems.reduce((sum, i) => sum + getItemRemainingQty(i), 0);
      if (remaining > 0) {
        pendingOrderQty += remaining;
        activeOrderDetails.push(
          `Açık Sipariş: ${ord.orderNo || 'SIP'} (${remaining} ${stock.unit || 'Adet'} - ${ord.siparisDurumu || 'Açık'})`
        );
      }
    }
  }

  const moves = stokHareketleri.filter(m => isMatch(m.productName, m.productCode));
  const totalOut = moves
    .filter(m => m.type === 'Çıkış' || m.type === 'Fire/Hurda')
    .reduce((sum, m) => sum + m.quantity, 0);

  const monthlyUsage = totalOut || Math.floor((stock.safetyStock || 10) * 1.2) || 15;
  const weeklyUsage = Math.ceil(monthlyUsage / 4);

  const currentStock = stock.currentStock ?? stock.initialQty ?? 0;
  const totalCoverage = currentStock + pendingReqQty + plannedQty + pendingOrderQty;
  const isUnderSafety = totalCoverage <= (stock.safetyStock || 0);
  const shortageQty = isUnderSafety ? (stock.safetyStock || 0) - totalCoverage : 0;

  return {
    pendingReqQty,
    pendingReqCount: pendingReqs.length,
    pendingReqs,
    plannedQty,
    plannedDetails,
    pendingOrderQty,
    activeOrderDetails,
    monthlyUsage,
    weeklyUsage,
    totalCoverage,
    isUnderSafety,
    shortageQty,
    totalPipelines: pendingReqQty + plannedQty + pendingOrderQty,
    hasProcesses: pendingReqQty > 0 || plannedQty > 0 || pendingOrderQty > 0
  };
}

export function extractStockCategories(stokKartlari: StokKarti[]): string[] {
  const cats = new Set<string>();
  stokKartlari.forEach(s => cats.add(s.category || 'Genel'));
  return Array.from(cats).sort((a, b) => a.localeCompare(b, 'tr'));
}

export function computeActiveFulfillmentRatio(siparisler: Siparis[]): number {
  const active = siparisler.filter(o => !o.cancelled && !isOrderFullyDelivered(o));
  const ordered: number[] = [];
  const received: number[] = [];
  for (const o of active) {
    for (const item of o.items) {
      ordered.push(item.quantity);
      received.push(getItemReceivedQty(item));
    }
  }
  const wasmRatio = wasmComputeAggregateFulfillmentRatio(ordered, received);
  if (wasmRatio !== null) return wasmRatio;
  const totalItemsQty = ordered.reduce((s, v) => s + v, 0);
  const totalDeliveredQty = received.reduce((s, v) => s + v, 0);
  const ratio = totalItemsQty > 0 ? Math.min(100, (totalDeliveredQty / totalItemsQty) * 100) : 100;
  return Math.round(ratio);
}

export function computeRecommendedReorderQty(currentStock: number, safetyStock: number): number {
  const wasm = getWasmExports();
  if (wasm) return wasm.wasm_compute_recommended_reorder_qty(currentStock, safetyStock);
  return Math.max(1, (safetyStock > 0 ? safetyStock * 3 : 10) - currentStock);
}
