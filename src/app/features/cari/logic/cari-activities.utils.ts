import { CariMovement, Siparis, SubcontractingWork } from '../../../models';
import { getItemNetPayable } from '../../../core/domain/order-math.utils';

export interface CariActivityItem {
  id: string;
  date: string;
  dueDate: string;
  type: string;
  cariId: string;
  documentNo: string;
  description: string;
  debit: number;
  credit: number;
  amount?: number;
  currency: '₺' | '$' | '€' | string;
  isOrder: boolean;
  isCompleted?: boolean;
  quantity: number;
  receivedQty?: number;
  runningBalance: number;
}

export function buildCariActivities(
  movements: CariMovement[],
  orders: Siparis[],
  subworks: SubcontractingWork[],
  getProductUnit: (productCode?: string, productName?: string) => string
): CariActivityItem[] {
  const activities: CariActivityItem[] = [];

  for (const m of movements) {
    activities.push({
      id: m.id,
      date: m.date,
      dueDate: m.dueDate || m.date,
      type: m.type,
      cariId: m.cariId,
      documentNo: m.documentNo,
      description: m.description,
      debit: m.direction === 'B' ? m.amount : 0,
      credit: m.direction === 'A' ? m.amount : 0,
      currency: m.currency,
      isOrder: false,
      quantity: 0,
      runningBalance: 0
    });
  }

  for (const o of orders) {
    if (o.cancelled) continue;
    let calculatedDueDate = o.date;
    if (o.vadeDays) {
      try {
        const ordDate = new Date(o.date);
        ordDate.setDate(ordDate.getDate() + o.vadeDays);
        calculatedDueDate = ordDate.toISOString().split('T')[0];
      } catch {
        calculatedDueDate = o.date;
      }
    }

    for (const item of o.items || []) {
      const deliveredQty = (item.deliveries || []).reduce((dSum, d) => dSum + d.quantity, 0);
      const isCompletedForItem = deliveredQty >= item.quantity;
      const useReceived = o.isClosed || o.siparisDurumu === 'Tamamlandı' || isCompletedForItem;
      const quantityToCount = useReceived ? deliveredQty : 0;
      const totalForItem = getItemNetPayable({ ...item, quantity: quantityToCount });

      activities.push({
        id: `${o.id}-${item.productCode}`,
        date: o.date,
        dueDate: calculatedDueDate,
        type: useReceived ? 'SATINALMA (Tamamlandı)' : 'Sipariş (Açık Bekleyen)',
        cariId: o.cariId,
        documentNo: o.orderNo,
        description: `${item.productName} (${useReceived ? quantityToCount : item.quantity} ${getProductUnit(item.productCode)})`,
        debit: 0,
        credit: useReceived ? totalForItem : 0,
        amount: totalForItem,
        currency: o.currency,
        isOrder: true,
        isCompleted: useReceived,
        quantity: item.quantity,
        receivedQty: deliveredQty,
        runningBalance: 0
      });
    }
  }

  for (const w of subworks) {
    if (w.status === 'TESLİM ALINDI' || w.status === 'İPTAL') continue;
    activities.push({
      id: w.id,
      date: w.sentDate,
      dueDate: w.expectedDate,
      type: 'Açık Fason İş',
      cariId: w.subcontractorId,
      documentNo: w.fasonNo || '',
      description: `Açık Fason: ${w.productName} (${(w.quantity || 0) - (w.receivedQty || 0)} adet bekleniyor)`,
      debit: 0,
      credit: 0,
      amount: 0,
      currency: w.currency || '₺',
      isOrder: true,
      isCompleted: false,
      quantity: w.quantity || 0,
      receivedQty: w.receivedQty || 0,
      runningBalance: 0
    });
  }

  return activities;
}
