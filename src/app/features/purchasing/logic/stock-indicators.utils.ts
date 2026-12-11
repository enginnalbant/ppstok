import { getItemRemainingQty, isOrderFullyDelivered } from '../../../core/domain';
import { EnrichedStock } from '../../../core/domain/stock-enrichment.utils';
import { PlannedOrder, Requisition, Siparis, StokHareketi } from '../../../models';
import { matchesProductIdentity } from './auto-reorder.utils';

export function computeStockIndicators(
  stock: any,
  requisitions: Requisition[],
  plannedOrders: PlannedOrder[],
  siparisler: Siparis[],
  stokHareketleri: StokHareketi[]
) {
  if (!stock) return null;
  const name = (stock.productName || '').trim().toLowerCase();
  const code = (stock.productCode || '').trim().toUpperCase();
  const isMatch = (n: string, c?: string) => matchesProductIdentity(name, code, n, c);

  const pendingReqs = requisitions.filter(r => r.status === 'Beklemede' && isMatch(r.productName, r.productCode));
  const pendingReqQty = pendingReqs.reduce((sum, r) => sum + r.quantity, 0);

  let plannedQty = 0;
  const plannedDetails: string[] = [];
  for (const pl of plannedOrders.filter(p => p.stage !== 'Siparişe Dönüştürüldü')) {
    const matchItems = (pl.items || []).filter(i => isMatch(i.productName, i.productCode));
    if (matchItems.length > 0) {
      const qty = matchItems.reduce((sum, i) => sum + i.quantity, 0);
      plannedQty += qty;
      plannedDetails.push(`Talep Plan: ${pl.title || 'Plan'} (${qty} ${stock.unit || 'Adet'} - ${pl.stage})`);
    }
  }

  let pendingOrderQty = 0;
  const activeOrderDetails: string[] = [];
  for (const ord of siparisler.filter(o => !o.cancelled && o.siparisDurumu !== 'Tamamlandı' && o.siparisDurumu !== 'İptal Edildi')) {
    const matchItems = (ord.items || []).filter(i => isMatch(i.productName, i.productCode));
    if (matchItems.length > 0) {
      const remaining = matchItems.reduce((sum, i) => sum + getItemRemainingQty(i), 0);
      if (remaining > 0) {
        pendingOrderQty += remaining;
        activeOrderDetails.push(`Açık Sipariş: ${ord.orderNo || 'SIP'} (${remaining} ${stock.unit || 'Adet'} - ${ord.siparisDurumu || 'Açık'})`);
      }
    }
  }

  const moves = stokHareketleri.filter(m => isMatch(m.productName, m.productCode));
  const totalOut = moves.filter(m => m.type === 'Çıkış' || m.type === 'Fire/Hurda').reduce((sum, m) => sum + m.quantity, 0);
  const monthlyUsage = totalOut || Math.floor((stock.safetyStock || 10) * 1.2) || 15;
  const totalCoverage = (stock.currentStock || 0) + pendingReqQty + plannedQty + pendingOrderQty;
  const isUnderSafety = totalCoverage <= (stock.safetyStock || 0);

  return {
    pendingReqQty,
    pendingReqCount: pendingReqs.length,
    pendingReqs,
    plannedQty,
    plannedDetails,
    pendingOrderQty,
    activeOrderDetails,
    monthlyUsage,
    weeklyUsage: Math.ceil(monthlyUsage / 4),
    totalCoverage,
    isUnderSafety,
    shortageQty: isUnderSafety ? (stock.safetyStock || 0) - totalCoverage : 0,
    totalPipelines: pendingReqQty + plannedQty + pendingOrderQty,
    hasProcesses: pendingReqQty > 0 || plannedQty > 0 || pendingOrderQty > 0
  };
}

export function computeProductCompactInfo(productName: string, stoklar: EnrichedStock[], siparisler: Siparis[]) {
  const stock = stoklar.find(s => s.productName === productName);
  const validOrders = siparisler.filter(o => !o.cancelled);
  const activeOrders = validOrders.filter(o => !isOrderFullyDelivered(o));
  const completedOrders = validOrders.filter(o => isOrderFullyDelivered(o));

  const pendingQty = activeOrders
    .flatMap(o => o.items || [])
    .filter(i => i.productName === productName && getItemRemainingQty(i) > 0)
    .reduce((sum, item) => sum + getItemRemainingQty(item), 0);

  const lastItem = completedOrders.flatMap(o => o.items || []).find(i => i.productName === productName);

  return {
    stock: stock ? stock.currentStock : 0,
    pendingQty,
    lastPrice: lastItem ? lastItem.price : 0
  };
}
