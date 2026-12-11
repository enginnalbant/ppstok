import type { Cari, Siparis } from '../../../models';
import { convertToTry } from '../../../core/domain/currency.utils';
import { getItemReceivedQty, getOrderTotalWithVat } from '../../../core/domain/order-math.utils';
import { getOrderDueDateStatus, isOrderFullyDelivered } from '../../../core/domain/order-status.utils';
import type { EnrichedStock } from '../../../core/domain/stock-enrichment.utils';

export interface SupplierVolumeItem {
  id: string;
  name: string;
  volume: number;
  ordersCount: number;
}

export interface SiparisDefteriStats {
  activeTotalTry: number;
  fulfillmentRate: number;
  lateOrdersCount: number;
  trySum: number;
  usdSum: number;
  eurSum: number;
  supplierVolumes: SupplierVolumeItem[];
  criticalInOrders: number;
  totalActiveCount: number;
}

export function computeSiparisDefteriStats(
  siparisler: Siparis[],
  cariler: Cari[],
  stoklar: EnrichedStock[]
): SiparisDefteriStats {
  const list = siparisler.filter(o => !o.cancelled);
  const active = list.filter(o => !isOrderFullyDelivered(o));

  let activeTotalTry = 0;
  let trySum = 0;
  let usdSum = 0;
  let eurSum = 0;
  let totalItemsQty = 0;
  let totalDeliveredQty = 0;

  for (const o of active) {
    const tot = getOrderTotalWithVat(o);
    activeTotalTry += convertToTry(tot, o.currency);
    if (o.currency === '₺') trySum += tot;
    else if (o.currency === '$') usdSum += tot;
    else if (o.currency === '€') eurSum += tot;

    for (const item of o.items) {
      totalItemsQty += item.quantity;
      totalDeliveredQty += getItemReceivedQty(item);
    }
  }

  const fulfillmentRate =
    totalItemsQty > 0 ? Math.min(100, Math.round((totalDeliveredQty / totalItemsQty) * 100)) : 0;
  const lateOrdersCount = active.filter(o => getOrderDueDateStatus(o).type === 'late').length;

  const supplierVolumes = cariler
    .map(c => {
      const activeCOrders = active.filter(o => o.cariId === c.id);
      const volume = activeCOrders.reduce(
        (sum, o) => sum + convertToTry(getOrderTotalWithVat(o), o.currency),
        0
      );
      return { id: c.id, name: c.name, volume, ordersCount: activeCOrders.length };
    })
    .filter(s => s.volume > 0)
    .sort((a, b) => b.volume - a.volume);

  const criticalInOrders = stoklar.filter(
    s => s.isCritical && active.some(o => o.items.some(item => item.productCode === s.productCode))
  ).length;

  return {
    activeTotalTry,
    fulfillmentRate,
    lateOrdersCount,
    trySum,
    usdSum,
    eurSum,
    supplierVolumes,
    criticalInOrders,
    totalActiveCount: active.length
  };
}
