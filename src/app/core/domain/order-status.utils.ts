import type { Siparis } from '../../models/order.models';
import { getItemReceivedQty, getItemRemainingQty } from './order-math.utils';
import { wasmClassifyOrderStatus, wasmComputeFulfillmentPct } from '../wasm/wasm-analytics';

export function isOrderFullyDelivered(order: Siparis): boolean {
  if (order.cancelled) return false;
  if (order.isClosed || order.siparisDurumu === 'Tamamlandı') return true;
  if (!order.items || order.items.length === 0) return false;
  return order.items.every(item => getItemRemainingQty(item) <= 0.0001);
}

export function getOrderStatus(order: Siparis): 'Açık' | 'Kısmi Teslim' | 'Tamamlandı' | 'İptal' {
  const items = order.items || [];
  const ordered = items.map(item => item.quantity || 0);
  const received = items.map(item => getItemReceivedQty(item));
  const wasmStatus = wasmClassifyOrderStatus(
    Boolean(order.cancelled),
    Boolean(order.isClosed),
    order.siparisDurumu === 'Tamamlandı',
    ordered,
    received
  );
  if (wasmStatus !== null) return wasmStatus;

  if (order.cancelled) return 'İptal';
  if (order.isClosed || order.siparisDurumu === 'Tamamlandı') return 'Tamamlandı';
  if (items.length === 0) return 'Açık';

  let totalOrdered = 0;
  let totalReceived = 0;
  let allItemsFulfilled = true;
  for (let i = 0; i < items.length; i++) {
    totalOrdered += ordered[i];
    totalReceived += received[i];
    if (ordered[i] > 0 && received[i] < ordered[i] - 0.0001) allItemsFulfilled = false;
  }

  if (totalOrdered <= 0 || totalReceived <= 0) return 'Açık';
  return allItemsFulfilled ? 'Tamamlandı' : 'Kısmi Teslim';
}

export function getOrderPercentFulfillment(order: Siparis): number {
  const items = order.items || [];
  const ordered = items.map(item => item.quantity || 0);
  const received = items.map(item => getItemReceivedQty(item));
  const wasmPct = wasmComputeFulfillmentPct(ordered, received);
  if (wasmPct !== null) return wasmPct;

  let totalOrdered = 0;
  let totalReceived = 0;
  for (let i = 0; i < items.length; i++) {
    totalOrdered += ordered[i];
    totalReceived += Math.min(ordered[i], received[i]);
  }
  return totalOrdered > 0 ? Math.min(100, Math.round((totalReceived / totalOrdered) * 100)) : 0;
}

export function getOrderDueDate(order: Siparis): string {
  if (!order.date || order.vadeDays === null || order.vadeDays === undefined) return '';
  const dateObj = new Date(order.date);
  if (isNaN(dateObj.getTime())) return '';
  dateObj.setDate(dateObj.getDate() + Number(order.vadeDays));
  if (isNaN(dateObj.getTime())) return '';
  return dateObj.toISOString().split('T')[0];
}

export function getOrderDueDateStatus(
  order: Siparis,
  referenceDate: Date = new Date()
): { text: string; type: 'normal' | 'late' | 'today' } {
  const dueDateStr = getOrderDueDate(order);
  if (!dueDateStr) return { text: '-', type: 'normal' };

  const status = getOrderStatus(order);
  if (status === 'Tamamlandı' || status === 'İptal') {
    return { text: dueDateStr, type: 'normal' };
  }

  const due = new Date(dueDateStr);
  if (isNaN(due.getTime())) return { text: '-', type: 'normal' };

  const today = new Date(referenceDate.getTime());
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { text: `${dueDateStr} (${Math.abs(diffDays)} gün gecikti)`, type: 'late' };
  }
  if (diffDays === 0) {
    return { text: `${dueDateStr} (Bugün!)`, type: 'today' };
  }
  return { text: `${dueDateStr} (${diffDays} gün kaldı)`, type: 'normal' };
}
