import type {
  PurchaseQuotationComparison, PurchaseQuotationSlot, Siparis, StockItem, StokKarti
} from '../../../models';
import { getItemReceivedQty } from '../../../core/domain/order-math.utils';
import { computePartStockSummary } from './stock-engine.utils';

export interface PurchaseRequirementSuggestion {
  partId: string;
  productCode: string;
  productName: string;
  unit: string;
  onHand: number;
  reserved: number;
  available: number;
  incoming: number;
  safetyStock: number;
  netCoverage: number;
  recommendedOrderQty: number;
  urgency: 'Kritik' | 'Yüksek' | 'Normal';
  explanation: string;
}

export interface QuotationEvaluation {
  comparisonId: string;
  quoteCount: number;
  bestPriceSlot: PurchaseQuotationSlot | null;
  fastestLeadSlot: PurchaseQuotationSlot | null;
  savingsVsHighest: number;
  deltaVsHistoricalPct: number | null;
}

export interface IncomingDeliveryItem {
  orderId: string;
  orderNo: string;
  cariId: string;
  orderDate: string;
  productCode: string;
  productName: string;
  orderedQty: number;
  receivedQty: number;
  remainingQty: number;
  unitPrice: number;
  currency: '₺' | '$' | '€';
  completionPct: number;
}

export function computePurchaseRequirements(
  parts: StokKarti[],
  stockItems: StockItem[],
  orders: Siparis[]
): PurchaseRequirementSuggestion[] {
  const list: PurchaseRequirementSuggestion[] = [];
  for (const part of parts) {
    if (part.archived) continue;
    const sum = computePartStockSummary(part, stockItems, orders);
    const netCoverage = sum.available + sum.incoming;
    if (netCoverage > sum.safetyStock) continue;
    const target = part.maxStock && part.maxStock > sum.safetyStock ? part.maxStock : Math.max(sum.safetyStock * 2, sum.safetyStock + 10);
    const recommendedOrderQty = Math.max(1, Math.ceil(target - netCoverage));
    const urgency: PurchaseRequirementSuggestion['urgency'] =
      sum.available <= 0 ? 'Kritik' : netCoverage < sum.safetyStock * 0.6 ? 'Yüksek' : 'Normal';
    list.push({
      partId: part.id, productCode: part.productCode, productName: part.productName, unit: part.unit,
      onHand: sum.onHand, reserved: sum.reserved, available: sum.available, incoming: sum.incoming,
      safetyStock: sum.safetyStock, netCoverage, recommendedOrderQty, urgency,
      explanation: `Kullanılabilir (${sum.available}) + yoldaki (${sum.incoming}) = ${netCoverage} ${part.unit}; emniyet (${sum.safetyStock}) altında olduğu için ${recommendedOrderQty} ${part.unit} önerildi.`
    });
  }
  const rank = { Kritik: 0, Yüksek: 1, Normal: 2 };
  return list.sort((a, b) => rank[a.urgency] - rank[b.urgency] || a.netCoverage - b.netCoverage);
}

export function upsertQuotationSlot(
  comparison: PurchaseQuotationComparison,
  slot: PurchaseQuotationSlot
): { ok: boolean; updated?: PurchaseQuotationComparison; error?: string } {
  if (![1, 2, 3].includes(slot.slotIndex)) {
    return { ok: false, error: 'Ürün başına en fazla 3 tedarikçi teklifi (slot 1-3) eklenebilir.' };
  }
  if (!slot.supplierName.trim() || slot.unitPrice <= 0) {
    return { ok: false, error: 'Tedarikçi adı ve pozitif birim fiyat zorunludur.' };
  }
  const filtered = (comparison.quotes || []).filter(q => q.slotIndex !== slot.slotIndex);
  const nextQuotes = [...filtered, slot].sort((a, b) => a.slotIndex - b.slotIndex).slice(0, 3);
  return {
    ok: true,
    updated: {
      ...comparison,
      quotes: nextQuotes,
      status: comparison.status === 'Taslak' ? 'Değerlendirmede' : comparison.status,
      updatedAt: new Date().toISOString()
    }
  };
}

export function evaluateQuotationComparison(comp: PurchaseQuotationComparison): QuotationEvaluation {
  const quotes = (comp.quotes || []).slice(0, 3);
  if (quotes.length === 0) {
    return { comparisonId: comp.id, quoteCount: 0, bestPriceSlot: null, fastestLeadSlot: null, savingsVsHighest: 0, deltaVsHistoricalPct: null };
  }
  const byPrice = [...quotes].sort((a, b) => a.unitPrice - b.unitPrice);
  const byLead = [...quotes].sort((a, b) => a.leadTimeDays - b.leadTimeDays);
  const best = byPrice[0];
  const worst = byPrice[byPrice.length - 1];
  const savingsVsHighest = Math.max(0, (worst.unitPrice - best.unitPrice) * comp.requestedQty);
  const hist = comp.historicalAvgPrice || 0;
  return {
    comparisonId: comp.id,
    quoteCount: quotes.length,
    bestPriceSlot: best,
    fastestLeadSlot: byLead[0],
    savingsVsHighest,
    deltaVsHistoricalPct: hist > 0 ? Math.round(((best.unitPrice - hist) / hist) * 100) : null
  };
}

export function computeIncomingDeliveries(orders: Siparis[]): IncomingDeliveryItem[] {
  const incoming: IncomingDeliveryItem[] = [];
  for (const ord of orders) {
    if (ord.cancelled || ord.isClosed) continue;
    for (const it of ord.items || []) {
      const received = getItemReceivedQty(it);
      const remaining = Math.max(0, (it.quantity || 0) - received);
      if (remaining <= 0) continue;
      incoming.push({
        orderId: ord.id, orderNo: ord.orderNo, cariId: ord.cariId, orderDate: ord.date,
        productCode: it.productCode, productName: it.productName, orderedQty: it.quantity,
        receivedQty: received, remainingQty: remaining, unitPrice: it.price, currency: ord.currency || '₺',
        completionPct: it.quantity > 0 ? Math.round((received / it.quantity) * 100) : 0
      });
    }
  }
  return incoming.sort((a, b) => b.orderDate.localeCompare(a.orderDate));
}
