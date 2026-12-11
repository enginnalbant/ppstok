import type { Cari, Siparis, SupplierPart, SupplierPricePoint } from '../../../models';
import { getItemReceivedQty } from '../../../core/domain/order-math.utils';

export interface SupplierInventoryProfile {
  cari: Cari;
  mappedPartCount: number;
  activeOrderCount: number;
  totalPurchasedUnits: number;
  fulfillmentPct: number;
  avgLeadTimeDays: number;
  totalSpend: number;
  lastOrderDate?: string;
}

export interface SupplierComparisonRow {
  supplierPart: SupplierPart;
  historicalAvgPrice: number;
  priceDeltaPct: number;
  isLowestPrice: boolean;
  isFastestLead: boolean;
}

export function extractHistoricalPurchasePrices(
  productCode: string,
  orders: Siparis[],
  supplierParts: SupplierPart[]
): SupplierPricePoint[] {
  const code = productCode.trim().toUpperCase();
  const points: SupplierPricePoint[] = [];

  for (const ord of orders) {
    if (ord.cancelled) continue;
    for (const item of ord.items || []) {
      if (item.productCode?.trim().toUpperCase() === code && item.price > 0) {
        points.push({
          date: ord.date,
          unitPrice: item.price,
          currency: ord.currency || '₺',
          minQty: item.quantity,
          sourceRef: ord.orderNo
        });
      }
    }
  }

  for (const sp of supplierParts) {
    if (sp.productCode.trim().toUpperCase() === code) {
      for (const h of sp.priceHistory || []) {
        points.push(h);
      }
      if (sp.unitPrice > 0) {
        points.push({
          date: sp.lastUpdated,
          unitPrice: sp.unitPrice,
          currency: sp.currency,
          sourceRef: sp.supplierSku
        });
      }
    }
  }

  return points.sort((a, b) => a.date.localeCompare(b.date));
}

export function computeSupplierProfiles(
  cariler: Cari[],
  orders: Siparis[],
  supplierParts: SupplierPart[]
): SupplierInventoryProfile[] {
  return cariler.map(cari => {
    const cariOrders = orders.filter(o => o.cariId === cari.id && !o.cancelled);
    const mapped = supplierParts.filter(sp => sp.cariId === cari.id);
    let orderedUnits = 0;
    let receivedUnits = 0;
    let totalSpend = 0;
    let lastOrderDate = '';

    for (const ord of cariOrders) {
      if (!lastOrderDate || ord.date > lastOrderDate) lastOrderDate = ord.date;
      for (const it of ord.items || []) {
        orderedUnits += it.quantity || 0;
        receivedUnits += getItemReceivedQty(it);
        totalSpend += (it.quantity || 0) * (it.price || 0);
      }
    }

    const fulfillmentPct = orderedUnits > 0 ? Math.min(100, Math.round((receivedUnits / orderedUnits) * 100)) : 100;
    const avgLeadTimeDays = mapped.length > 0
      ? Math.round(mapped.reduce((s, m) => s + (m.leadTimeDays || 0), 0) / mapped.length)
      : 7;

    return {
      cari,
      mappedPartCount: mapped.length,
      activeOrderCount: cariOrders.filter(o => !o.isClosed).length,
      totalPurchasedUnits: receivedUnits,
      fulfillmentPct,
      avgLeadTimeDays,
      totalSpend,
      lastOrderDate: lastOrderDate || undefined
    };
  });
}

export function compareSuppliersForPart(
  productCode: string,
  supplierParts: SupplierPart[],
  orders: Siparis[]
): SupplierComparisonRow[] {
  const code = productCode.trim().toUpperCase();
  const candidates = supplierParts.filter(sp => sp.productCode.trim().toUpperCase() === code);
  if (candidates.length === 0) return [];

  const history = extractHistoricalPurchasePrices(productCode, orders, candidates);
  const histAvg = history.length > 0
    ? history.reduce((s, p) => s + p.unitPrice, 0) / history.length
    : 0;

  const minPrice = Math.min(...candidates.map(c => c.unitPrice));
  const minLead = Math.min(...candidates.map(c => c.leadTimeDays));

  return candidates
    .map(sp => {
      const priceDeltaPct = histAvg > 0 ? Math.round(((sp.unitPrice - histAvg) / histAvg) * 100) : 0;
      return {
        supplierPart: sp,
        historicalAvgPrice: Math.round(histAvg * 100) / 100,
        priceDeltaPct,
        isLowestPrice: sp.unitPrice === minPrice,
        isFastestLead: sp.leadTimeDays === minLead
      };
    })
    .sort((a, b) => a.supplierPart.unitPrice - b.supplierPart.unitPrice);
}
