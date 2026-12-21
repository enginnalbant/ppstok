import type { Siparis, SiparisKalem } from '../../models';
import { computeLineFinancials, computeOrderFinancialSummary } from '../domain/financial-document.utils';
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

function formatMoney(val: number, currency: string | undefined): string {
  return `${val.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency || '₺'}`;
}

export function calcPendingItemTotals(item: SiparisKalem, qty: number) {
  const b = computeLineFinancials(item, qty);
  return {
    rawTotal: b.rawTotal,
    discount: b.discountAmount,
    vatBase: b.vatBase,
    vatAmount: b.vatAmount,
    tevkifatAmount: b.tevkifatAmount,
    netTotal: b.netPayable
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

    const summary = computeOrderFinancialSummary(order);
    const orderedTotals = summary.ordered;

    displayItems.forEach(item => {
      pendingKalemCount++;
      const remaining = getItemRemainingQty(item);
      const ordered = item.quantity || 0;
      const received = getItemReceivedQty(item);
      const calcs = calcPendingItemTotals(item, ordered);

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

    addSummaryRow('Sipariş Toplamı (Tam Liste):', orderedTotals.rawTotal);
    if (orderedTotals.discountTotal > 0) {
      addSummaryRow('(-) İskonto Toplamı:', orderedTotals.discountTotal);
      addSummaryRow('KDV Matrahı:', orderedTotals.vatBaseTotal);
    }
    addSummaryRow('Hesaplanan KDV:', orderedTotals.vatTotal);
    if (orderedTotals.tevkifatTotal > 0) {
      addSummaryRow('(-) Tevkifat Toplamı:', orderedTotals.tevkifatTotal);
    }
    addSummaryRow('SİPARİŞ NET TOPLAMI:', orderedTotals.netPayable);

    if (orderIdx < sortedOrders.length - 1) {
      rawRows.push(['', '', '', '', '', '', '', '', '', '', '', '']);
    }
  });

  return { sortedOrders, rawRows, pendingKalemCount };
}
