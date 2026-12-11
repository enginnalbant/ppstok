import type { PlannedOrder, PlannedOrderItem } from '../../models';
import { pdfSafe } from './pdf-font.utils';

export interface PlanningMatrixPdfInput {
  activeGroup: PlannedOrder;
  suppliers: string[];
  selectedQuotes: Record<string, number>;
}

export function shortenSupplierName(name: string): string {
  if (!name) return '';
  const parts = name.split(/\s+-\s+|\s+\/\s+|\s+VE\s+|\s+ve\s+|\s+&\s+/i);
  let clean = parts[0];
  clean = clean.replace(
    /\b(LTD\.?\s*ŞTİ\.?|A\.Ş\.?|SAN\.?\s*VE\s*TİC\.?|LİMİTED\s*ŞİRKETİ|CO\.?|ŞTİ\.?|TİC\.?|LTD\.?)\b/gi,
    ''
  );
  clean = clean.replace(/\s+/g, ' ').trim();
  const words = clean.split(' ');
  if (words.length > 2) {
    clean = words.slice(0, 2).join(' ');
  }
  return clean.toUpperCase();
}

function getSelectedBasePrice(item: PlannedOrderItem, selectedQuotes: Record<string, number>): number {
  const sChoice = selectedQuotes[item.id];
  if (sChoice !== undefined && item.quotes?.[sChoice]) {
    return item.quotes[sChoice].price;
  }
  return item.price || 0;
}

function getSupplierSum(items: PlannedOrderItem[], supplier: string): number {
  return items.reduce((sum, item) => {
    const q = item.quotes?.find(quote => quote.supplier === supplier);
    return sum + (q ? item.quantity * q.price : 0);
  }, 0);
}

export function buildPlanningMatrixTableData(
  input: PlanningMatrixPdfInput,
  hasLoadedFont: boolean
): { headers: string[]; bodyData: string[][] } {
  const { activeGroup, suppliers, selectedQuotes } = input;
  const currency = activeGroup.currency || '₺';
  const s = (t: string | undefined | null) => pdfSafe(t, hasLoadedFont);

  const headers = [
    s('Ürün Kodu'),
    s('Ürün Tanımı'),
    s('Miktar'),
    s('Son Alınan Fiyat')
  ];

  suppliers.forEach(sup => {
    const short = shortenSupplierName(sup);
    headers.push(s(`${short} Fiyatı`));
    headers.push(s(`${short} Toplamı`));
  });

  headers.push(s('Seçilen Tedarikçi'), s('KDV'), s('Açıklama'));

  const bodyData: string[][] = activeGroup.items.map(item => {
    const row: string[] = [
      s(item.productCode || 'STK-GENEL'),
      s(item.productName || ''),
      s(`${item.quantity} Adet`),
      s(`${(item.price || 0).toFixed(2)} ${currency}`)
    ];

    suppliers.forEach(sup => {
      const q = item.quotes?.find(quote => quote.supplier === sup);
      row.push(q ? s(`${q.price.toFixed(2)} ${currency}`) : '-');
      row.push(q ? s(`${(item.quantity * q.price).toFixed(2)} ${currency}`) : '-');
    });

    row.push('');
    const basePrice = getSelectedBasePrice(item, selectedQuotes);
    const vatAmount = item.quantity * basePrice * 0.2;
    row.push(s(`${vatAmount.toFixed(2)} ${currency}`));
    row.push('');
    return row;
  });

  const subtotalRow: string[] = [s('TOPLAM (KDV HARİÇ)'), '', '', ''];
  suppliers.forEach(sup => {
    subtotalRow.push('');
    subtotalRow.push(s(`${getSupplierSum(activeGroup.items, sup).toFixed(2)} ${currency}`));
  });
  subtotalRow.push('', '', '');
  bodyData.push(subtotalRow);

  const totalBase = activeGroup.items.reduce(
    (sum, item) => sum + item.quantity * getSelectedBasePrice(item, selectedQuotes),
    0
  );
  const totalVat = totalBase * 0.2;

  const vatRow: string[] = [s('TOPLAM KDV (%20)'), '', '', ''];
  suppliers.forEach(sup => {
    vatRow.push('');
    vatRow.push(s(`${(getSupplierSum(activeGroup.items, sup) * 0.2).toFixed(2)} ${currency}`));
  });
  vatRow.push('', s(`${totalVat.toFixed(2)} ${currency}`), '');
  bodyData.push(vatRow);

  const grandRow: string[] = [s('GENEL TOPLAM (KDV DAHİL)'), '', '', ''];
  suppliers.forEach(sup => {
    grandRow.push('');
    grandRow.push(s(`${(getSupplierSum(activeGroup.items, sup) * 1.2).toFixed(2)} ${currency}`));
  });
  grandRow.push('', s(`${(totalVat + totalBase).toFixed(2)} ${currency}`), '');
  bodyData.push(grandRow);

  return { headers, bodyData };
}
