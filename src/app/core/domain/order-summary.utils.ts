import type { Cari, Siparis, SubcontractingWork } from '../../models';
import { wasmCariAbbreviation } from '../wasm/wasm-text';
import {
  getItemDiscountAmount,
  getItemDiscountedTotal,
  getItemNetPayable,
  getItemReceivedQty,
  getItemTevkifatAmount,
  getItemTotalWithVat,
  getItemVatAmount
} from './order-math.utils';

function sumOrderItems(order: Siparis, fn: (item: Siparis['items'][number]) => number): number {
  const useReceived = order.siparisDurumu === 'Tamamlandı' || order.isClosed;
  return (order.items || []).reduce((sum, item) => {
    const q = useReceived ? getItemReceivedQty(item) : (item.quantity ?? 0);
    return sum + fn({ ...item, quantity: q });
  }, 0);
}

export function getOrderTotalWithoutVat(order: Siparis): number {
  return sumOrderItems(order, getItemDiscountedTotal);
}

export function getOrderTotalDiscount(order: Siparis): number {
  return sumOrderItems(order, getItemDiscountAmount);
}

export function getOrderTotalTevkifat(order: Siparis): number {
  return sumOrderItems(order, getItemTevkifatAmount);
}

export function getOrderTotalNetPayable(order: Siparis): number {
  return sumOrderItems(order, getItemNetPayable);
}

export function getOrderTotalVat(order: Siparis): number {
  return sumOrderItems(order, getItemVatAmount);
}

export function getOrderTotalWithVat(order: Siparis): number {
  return sumOrderItems(order, getItemTotalWithVat);
}

export function getCleanOrderNotes(notes: string | null | undefined): string {
  if (!notes) return '';
  return notes
    .replace(/\[Onaylı Planlamadan\]\s*/gi, '')
    .replace(/\[Teklif Karşılaştırma\].*?güncellendi\.?\s*/gi, '')
    .replace(/Talep listesinden oluşturuldu\.?\s*/gi, '')
    .replace(/Notlar:\s*/gi, '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getCariAbbreviationFromList(cariler: Cari[], cariId: string): string {
  const cari = cariler.find(c => c.id === cariId);
  if (!cari) return 'XXX';
  const wasmAbbrev = wasmCariAbbreviation(cari.name);
  if (wasmAbbrev) return wasmAbbrev;
  const clean = cari.name.replace(/[^a-zA-Z0-9ŞĞÜÖİÇşğüöıç]/g, '').toUpperCase();
  return clean.substring(0, 3).padEnd(3, 'X');
}

export function getNextGeneralOrderNo(siparisler: Siparis[]): string {
  const year = new Date().getFullYear();
  const yearRe = new RegExp(`SIP-${year}-(\\d+)`);
  let maxNum = 0;
  for (const ord of siparisler) {
    const match = (ord.orderNo || '').match(yearRe);
    if (match) {
      maxNum = Math.max(maxNum, parseInt(match[1], 10));
    } else {
      const anyNumMatch = (ord.orderNo || '').match(/(\d+)/g);
      const lastNumStr = anyNumMatch?.[anyNumMatch.length - 1];
      if (lastNumStr && lastNumStr.length >= 3) {
        const parsed = parseInt(lastNumStr, 10);
        if (!isNaN(parsed) && parsed < 9999) maxNum = Math.max(maxNum, parsed);
      }
    }
  }
  return `SIP-${year}-${(maxNum + 1).toString().padStart(4, '0')}`;
}

export function getNextCariOrderNo(cariler: Cari[], siparisler: Siparis[], cariId: string): string {
  const year = new Date().getFullYear();
  if (!cariId) return `SIP-XXX-${year}-0001`;
  const abbrev = getCariAbbreviationFromList(cariler, cariId);
  let maxNum = 0;
  for (const ord of siparisler.filter(o => o.cariId === cariId)) {
    const match = ord.cariOrderNo?.match(/(\d+)$/);
    if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
  }
  return `SIP-${abbrev}-${year}-${(maxNum + 1).toString().padStart(4, '0')}`;
}

export function getNextGeneralFasonNo(works: SubcontractingWork[]): string {
  const year = new Date().getFullYear();
  const yearRe = new RegExp(`FSN-${year}-(\\d+)`);
  let maxNum = 0;
  for (const work of works) {
    if (!work.fasonNo) continue;
    const match = work.fasonNo.match(yearRe) || work.fasonNo.match(/(\d+)$/);
    if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
  }
  return `FSN-${year}-${(maxNum + 1).toString().padStart(4, '0')}`;
}

export function getNextCariFasonNo(cariler: Cari[], works: SubcontractingWork[], cariId: string): string {
  const year = new Date().getFullYear();
  if (!cariId) return `FSN-XXX-${year}-0001`;
  const abbrev = getCariAbbreviationFromList(cariler, cariId);
  let maxNum = 0;
  for (const work of works.filter(w => w.subcontractorId === cariId)) {
    const match = work.cariFasonNo?.match(/(\d+)$/);
    if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
  }
  return `FSN-${abbrev}-${year}-${(maxNum + 1).toString().padStart(4, '0')}`;
}

export function getElapsedDays(createdAtStr: string | undefined): number {
  if (!createdAtStr) return 0;
  try {
    let date: Date;
    if (createdAtStr.includes('-') || createdAtStr.includes('.')) {
      const sep = createdAtStr.includes('-') ? '-' : '.';
      const parts = createdAtStr.split(' ');
      const dp = parts[0].split(sep);
      if (sep === '-' && dp[0].length === 4) {
        date = new Date(createdAtStr.replace(/-/g, '/'));
      } else {
        const [hour, minute] = parts[1] ? parts[1].split(':').map(n => parseInt(n, 10)) : [0, 0];
        date = new Date(parseInt(dp[2], 10), parseInt(dp[1], 10) - 1, parseInt(dp[0], 10), hour, minute);
      }
    } else {
      date = new Date(createdAtStr);
    }
    if (isNaN(date.getTime())) return 0;
    const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays < 0 ? 0 : diffDays;
  } catch {
    return 0;
  }
}
