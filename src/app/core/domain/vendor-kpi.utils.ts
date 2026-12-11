import type { Cari, CariMovement } from '../../models/cari.models';
import type { Siparis } from '../../models/order.models';
import { getWasmExports } from '../wasm/wasm-engine';
import { convertToTry } from './currency.utils';
import { getItemDiscountedTotal, getItemReceivedQty } from './order-math.utils';

const GRADE_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function computeVendorKpis(caris: Cari[], orders: Siparis[]) {
  const wasm = getWasmExports();

  return caris
    .map(cari => {
      const vendorOrders = orders.filter(o => o.cariId === cari.id && !o.cancelled);
      let totalItems = 0;
      let onTimeDeliveriesCount = 0;
      let inFullItemsCount = 0;
      let totalSiparisValTry = 0;
      let delayedDaysSum = 0;
      let totalDeliveries = 0;

      for (const o of vendorOrders) {
        const orderDateVal = new Date(o.date);
        const validOrderDate = !isNaN(orderDateVal.getTime());
        const vadeDays = o.vadeDays || 14;
        const expectedDate = validOrderDate
          ? new Date(orderDateVal.getTime() + vadeDays * 24 * 60 * 60 * 1000)
          : null;

        for (const it of o.items || []) {
          totalItems++;
          const orderedQty = it.quantity || 0;
          if (orderedQty > 0 && getItemReceivedQty(it) >= orderedQty) {
            inFullItemsCount++;
          }

          for (const d of it.deliveries || []) {
            totalDeliveries++;
            const delDate = new Date(d.date);
            if (!expectedDate || isNaN(delDate.getTime()) || delDate <= expectedDate) {
              onTimeDeliveriesCount++;
            } else {
              const diffDays = Math.ceil((delDate.getTime() - expectedDate.getTime()) / (1000 * 60 * 60 * 24));
              delayedDaysSum += Math.max(0, diffDays);
            }
          }

          totalSiparisValTry += convertToTry(getItemDiscountedTotal(it), o.currency);
        }
      }

      const denom = totalDeliveries + totalItems;
      const otifScore = wasm
        ? wasm.wasm_compute_otif_score(onTimeDeliveriesCount, inFullItemsCount, totalDeliveries, totalItems)
        : totalDeliveries > 0 && denom > 0
          ? Math.min(100, Math.round(((onTimeDeliveriesCount + inFullItemsCount) / denom) * 100))
          : 100;

      const lateDeliveries = totalDeliveries - onTimeDeliveriesCount;
      const avgDelay = wasm
        ? wasm.wasm_compute_avg_delay(delayedDaysSum, totalDeliveries, onTimeDeliveriesCount)
        : lateDeliveries > 0
          ? Math.round(delayedDaysSum / lateDeliveries)
          : 0;

      const grade = wasm
        ? GRADE_LETTERS[wasm.wasm_compute_vendor_grade(otifScore)] ?? 'A'
        : otifScore < 60
          ? 'D'
          : otifScore < 75
            ? 'C'
            : otifScore < 90
              ? 'B'
              : 'A';

      return {
        cariId: cari.id,
        cariName: cari.name,
        taxNo: cari.taxNo || 'Girilmedi',
        orderCount: vendorOrders.length,
        totalSpend: totalSiparisValTry,
        otifScore,
        avgDelay,
        grade,
        performanceText:
          otifScore >= 90
            ? 'Mükemmel'
            : otifScore >= 75
              ? 'Güvenilir'
              : otifScore >= 60
                ? 'Geliştirilmeli'
                : 'Riskli / Zayıf'
      };
    })
    .sort((a, b) => b.otifScore - a.otifScore);
}

export function getNextUpcomingDueMovement(
  movements: CariMovement[],
  referenceDate: Date = new Date()
): { dueDate: string; amount: number; currency: string; avgPaymentDays: number } {
  const todayStr = referenceDate.toISOString().split('T')[0];
  const payable = movements.filter(m => m.direction === 'A' && m.dueDate);

  let daysSum = 0;
  let daysCount = 0;
  for (const m of payable) {
    const d1 = new Date(m.date).getTime();
    const d2 = new Date(m.dueDate).getTime();
    if (!isNaN(d1) && !isNaN(d2) && d2 >= d1) {
      daysSum += Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
      daysCount++;
    }
  }
  const avgPaymentDays = daysCount > 0 ? Math.round(daysSum / daysCount) : 0;

  const upcoming = payable
    .filter(m => m.dueDate >= todayStr)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (upcoming.length > 0) {
    return {
      dueDate: upcoming[0].dueDate,
      amount: upcoming[0].amount,
      currency: upcoming[0].currency || '₺',
      avgPaymentDays
    };
  }

  const overdue = payable
    .filter(m => m.dueDate < todayStr)
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  if (overdue.length > 0) {
    return {
      dueDate: overdue[0].dueDate,
      amount: overdue[0].amount,
      currency: overdue[0].currency || '₺',
      avgPaymentDays
    };
  }

  return { dueDate: '', amount: 0, currency: '₺', avgPaymentDays };
}
