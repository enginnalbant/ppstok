import type { Siparis, StockItem, StokKarti } from '../../../models';
import { getItemReceivedQty } from '../../../core/domain/order-math.utils';

export type StockHealthLevel = 'out' | 'critical' | 'warning' | 'healthy' | 'excess';

export interface PartStockSummary {
  partId: string;
  productCode: string;
  productName: string;
  onHand: number;
  reserved: number;
  available: number;
  incoming: number;
  safetyStock: number;
  maxStock: number;
  unitCost: number;
  totalValue: number;
  health: StockHealthLevel;
}

export function computePartStockSummary(
  part: StokKarti,
  stockItems: StockItem[],
  orders: Siparis[],
  lowStockWarningRatio = 1.25
): PartStockSummary {
  const items = stockItems.filter(si => si.partId === part.id || si.productCode === part.productCode);
  const itemsQty = items.reduce((s, i) => s + (i.quantity || 0), 0);
  const onHand = items.length > 0 ? itemsQty : part.initialQty || 0;
  const reserved = items.length > 0
    ? items.reduce((s, i) => s + (i.reservedQty || 0), 0)
    : part.reservedQty || 0;
  const available = Math.max(0, onHand - reserved);

  let incoming = 0;
  for (const ord of orders) {
    if (ord.cancelled || ord.isClosed) continue;
    for (const it of ord.items || []) {
      if (it.productCode?.toUpperCase() === part.productCode.toUpperCase()) {
        incoming += Math.max(0, it.quantity - getItemReceivedQty(it));
      }
    }
  }

  const safety = part.safetyStock || 0;
  const maxStock = part.maxStock || (safety > 0 ? safety * 5 : 0);
  const unitCost = part.purchasePrice || items.find(i => (i.unitCost || 0) > 0)?.unitCost || 0;
  let health: StockHealthLevel = 'healthy';
  if (onHand <= 0) health = 'out';
  else if (onHand <= safety) health = 'critical';
  else if (safety > 0 && onHand <= safety * lowStockWarningRatio) health = 'warning';
  else if (maxStock > 0 && onHand > maxStock) health = 'excess';

  return {
    partId: part.id,
    productCode: part.productCode,
    productName: part.productName,
    onHand,
    reserved,
    available,
    incoming,
    safetyStock: safety,
    maxStock,
    unitCost,
    totalValue: Math.max(0, onHand) * unitCost,
    health
  };
}

export function computeStockHealthDistribution(summaries: PartStockSummary[]): Record<StockHealthLevel, number> {
  const dist: Record<StockHealthLevel, number> = { out: 0, critical: 0, warning: 0, healthy: 0, excess: 0 };
  for (const s of summaries) dist[s.health]++;
  return dist;
}
