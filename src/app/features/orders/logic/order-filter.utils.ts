import type { Siparis, SiparisKalem } from '../../../models';
import { convertToTry } from '../../../core/domain/currency.utils';
import {
  getItemNetPayable,
  getItemReceivedQty,
  getOrderTotalWithVat
} from '../../../core/domain/order-math.utils';
import {
  getOrderDueDate,
  getOrderDueDateStatus,
  getOrderStatus
} from '../../../core/domain/order-status.utils';

export interface OrderFilterCriteria {
  query: string;
  cariFilter: string;
  statusFilter: string;
  showOnlyLate: boolean;
  showHighValue: boolean;
  showOnlyForeignCurrency: boolean;
  sortColumn: string;
  isSortAsc: boolean;
}

export function getItemEffectiveTotal(item: SiparisKalem, order: Siparis): number {
  const useReceived = order.siparisDurumu === 'Tamamlandı' || order.isClosed;
  const q = useReceived ? getItemReceivedQty(item) : (item.quantity ?? 0);
  return getItemNetPayable({ ...item, quantity: q });
}

export function filterAndSortOrders(
  siparisler: Siparis[],
  criteria: OrderFilterCriteria,
  getCariName: (id: string) => string
): Siparis[] {
  let list = siparisler;
  const query = criteria.query.toLowerCase().trim();

  if (query) {
    list = list.filter(ord => {
      const cari = getCariName(ord.cariId).toLowerCase();
      const no = ord.orderNo.toLowerCase();
      const notes = (ord.notes || '').toLowerCase();
      const hasMatchingProduct = ord.items.some(
        item =>
          item.productName.toLowerCase().includes(query) ||
          item.productCode.toLowerCase().includes(query)
      );
      return no.includes(query) || cari.includes(query) || notes.includes(query) || hasMatchingProduct;
    });
  }

  if (criteria.cariFilter !== 'ALL') {
    list = list.filter(ord => ord.cariId === criteria.cariFilter);
  }

  if (criteria.statusFilter !== 'ALL') {
    list = list.filter(ord => getOrderStatus(ord) === criteria.statusFilter);
  }

  if (criteria.showOnlyLate) {
    list = list.filter(ord => getOrderDueDateStatus(ord).type === 'late');
  }

  if (criteria.showHighValue) {
    list = list.filter(ord => convertToTry(getOrderTotalWithVat(ord), ord.currency) >= 50000);
  }

  if (criteria.showOnlyForeignCurrency) {
    list = list.filter(ord => ord.currency !== '₺');
  }

  const col = criteria.sortColumn;
  const asc = criteria.isSortAsc;

  return [...list].sort((a, b) => {
    let valA: string | number = '';
    let valB: string | number = '';

    if (col === 'date') {
      valA = a.date;
      valB = b.date;
    } else if (col === 'orderNo') {
      valA = a.orderNo;
      valB = b.orderNo;
    } else if (col === 'cari') {
      valA = getCariName(a.cariId);
      valB = getCariName(b.cariId);
    } else if (col === 'amount') {
      valA = getOrderTotalWithVat(a);
      valB = getOrderTotalWithVat(b);
    } else if (col === 'vade') {
      valA = getOrderDueDate(a);
      valB = getOrderDueDate(b);
    } else if (col === 'status') {
      valA = getOrderStatus(a);
      valB = getOrderStatus(b);
    }

    if (valA < valB) return asc ? -1 : 1;
    if (valA > valB) return asc ? 1 : -1;
    return 0;
  });
}
