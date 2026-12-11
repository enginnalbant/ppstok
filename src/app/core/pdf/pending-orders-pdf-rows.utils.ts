import type { Siparis, SiparisKalem } from '../../models';
import { getItemReceivedQty, getItemRemainingQty } from '../domain/order-math.utils';
import { formatDateTr, pdfSafe } from './pdf-font.utils';

export interface PendingOrdersPdfInput {
  orders: Siparis[];
  getCariName: (cariId: string) => string;
  getCleanOrderNotes: (notes: string | null | undefined) => string;
  selectedCariFilter?: string;
  searchQuery?: string;
}

export interface PendingOrderRowsResult {
  sortedOrders: Siparis[];
  rawRows: string[][];
  pendingKalemCount: number;
}

export const PENDING_ORDER_COLUMNS: readonly string[] = [
  'SİPARİŞ NO',
  'TARİH',
  'CARİ',
  'ÜRÜN',
  'SİPARİŞ ADEDİ',
  'BİRİM FİYAT',
  'KDV',
  'İSKONTO / TEVKİFAT',
  'GELEN ADET',
  'KALAN ADET',
  'TOPLAM',
  'NOT'
];

function formatMoney(val: number, currency: string): string {
  return `${val.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export function calcPendingItemTotals(item: SiparisKalem, qty: number) {
  const rawTotal = qty * (item.price ?? 0);
  const discount = rawTotal * ((item.discountRate ?? 0) / 100);
  const discTotal = rawTotal - discount;
  const vr = item.vatRate ?? 0;

  const vatBase = item.vatType === 'including' ? discTotal / (1 + vr / 100) : discTotal;
  const vatAmount = item.vatType === 'including' ? discTotal - vatBase : discTotal * (vr / 100);

  let tevkifatAmount = 0;
  if (item.tevkifatRate && item.tevkifatRate !== 'none') {
    const parts = item.tevkifatRate.split('/');
    if (parts.length === 2) {
      const num = parseFloat(parts[0]);
      const den = parseFloat(parts[1]);
      if (!isNaN(num) && !isNaN(den) && den !== 0) {
        tevkifatAmount = vatAmount * (num / den);
      }
    }
  }

  return {
    rawTotal,
    discount,
    vatBase,
    vatAmount,
    tevkifatAmount,
    netTotal: vatBase + vatAmount - tevkifatAmount
  };
}

function buildDiscountTevLabel(item: SiparisKalem): string {
  const hasDiscount = Boolean(item.discountRate && item.discountRate > 0);
  const hasTevkifat = Boolean(item.tevkifatRate && item.tevkifatRate !== 'none');
  if (hasDiscount && hasTevkifat) return `-%${item.discountRate} İsk. / ${item.tevkifatRate} Tev.`;
  if (hasDiscount) return `-%${item.discountRate} İsk.`;
  if (hasTevkifat) return `${item.tevkifatRate} Tev.`;
  return '-';
}

export function buildPendingOrderRows(
  input: PendingOrdersPdfInput,
  hasLoadedFont: boolean
): PendingOrderRowsResult {
  const sortedOrders = [...input.orders].sort((a, b) =>
    (a.orderNo || '').localeCompare(b.orderNo || '', 'tr-TR', { numeric: true })
  );

  const rawRows: string[][] = [];
  let pendingKalemCount = 0;
  const s = (text: string) => pdfSafe(text, hasLoadedFont);

  sortedOrders.forEach((order, orderIdx) => {
    const parentCari = input.getCariName(order.cariId);
    const displayItems = order.items || [];
    if (displayItems.length === 0) return;

    let accumRawTotal = 0;
    let accumDiscount = 0;
    let accumVatBase = 0;
    let accumVatAmount = 0;
    let accumTevkifatAmount = 0;
    let accumNetTotal = 0;

    displayItems.forEach(item => {
      pendingKalemCount++;
      const remaining = getItemRemainingQty(item);
      const ordered = item.quantity || 0;
      const received = getItemReceivedQty(item);
      const calcs = calcPendingItemTotals(item, ordered);

      accumRawTotal += calcs.rawTotal;
      accumDiscount += calcs.discount;
      accumVatBase += calcs.vatBase;
      accumVatAmount += calcs.vatAmount;
      accumTevkifatAmount += calcs.tevkifatAmount;
      accumNetTotal += calcs.netTotal;

      const productDesc = (item.productCode ? `[${item.productCode}] ` : '') + item.productName;
      const vatTypeSuffix = item.vatType === 'including' ? 'Dahil' : '+KDV';
      const vatText = `%${item.vatRate} (${vatTypeSuffix})`;
      const cleanNotes = input.getCleanOrderNotes(order.notes) || '-';

      rawRows.push([
        order.orderNo,
        formatDateTr(order.date),
        parentCari,
        productDesc,
        ordered.toLocaleString('tr-TR'),
        formatMoney(item.price || 0, order.currency),
        vatText,
        buildDiscountTevLabel(item),
        received.toLocaleString('tr-TR'),
        remaining.toLocaleString('tr-TR'),
        formatMoney(calcs.netTotal, order.currency),
        cleanNotes
      ]);
    });

    const addSummaryRow = (label: string, val: number) => {
      rawRows.push(['', '', '', s(label), '', '', '', '', '', '', formatMoney(val, order.currency), '']);
    };

    addSummaryRow('Sipariş Toplamı (Tam Liste):', accumRawTotal);
    if (accumDiscount > 0) {
      addSummaryRow('(-) İskonto Toplamı:', accumDiscount);
      addSummaryRow('KDV Matrahı:', accumVatBase);
    }
    addSummaryRow('Hesaplanan KDV:', accumVatAmount);
    if (accumTevkifatAmount > 0) {
      addSummaryRow('(-) Tevkifat Toplamı:', accumTevkifatAmount);
    }
    addSummaryRow('SİPARİŞ NET TOPLAMI:', accumNetTotal);

    if (orderIdx < sortedOrders.length - 1) {
      rawRows.push(['', '', '', '', '', '', '', '', '', '', '', '']);
    }
  });

  return { sortedOrders, rawRows, pendingKalemCount };
}
