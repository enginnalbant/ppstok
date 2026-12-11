import type { Siparis, StokKarti } from '../../models';
import { getItemReceivedQty } from './order-math.utils';

export interface EnrichedStock extends StokKarti {
  orderedQty: number;
  receivedQty: number;
  currentStock: number;
  lastReceivedDate?: string;
  isCritical: boolean;
}

export function computeEnrichedStocks(stokKartlari: StokKarti[], siparisler: Siparis[]): EnrichedStock[] {
  const orders = siparisler.filter(o => !o.cancelled);

  return stokKartlari.map(st => {
    let orderedQty = 0;
    let receivedQty = 0;
    let lastReceivedDate = '';

    for (const ord of orders) {
      for (const item of ord.items || []) {
        const isMatch =
          (item.productCode &&
            st.productCode &&
            item.productCode.trim().toUpperCase() === st.productCode.trim().toUpperCase()) ||
          item.productName.trim().toLowerCase() === st.productName.trim().toLowerCase();

        if (isMatch) {
          orderedQty += item.quantity;
          receivedQty += getItemReceivedQty(item);

          if (item.deliveries && item.deliveries.length > 0) {
            const sorted = [...item.deliveries].sort((a, b) => b.date.localeCompare(a.date));
            const latestDate = sorted[0].date;
            if (!lastReceivedDate || latestDate > lastReceivedDate) {
              lastReceivedDate = latestDate;
            }
          }
        }
      }
    }

    // initialQty is maintained as the live physical stock level by deliveries, mal kabul, fason, and stock movements
    const currentStock = st.initialQty || 0;
    const isCritical = currentStock <= st.safetyStock;

    return {
      ...st,
      orderedQty,
      receivedQty,
      currentStock,
      lastReceivedDate: lastReceivedDate || undefined,
      isCritical
    };
  });
}
