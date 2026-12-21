import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Cari, Siparis } from '../../models';
import { computeLineFinancials, computeOrderFinancialSummary } from '../domain/financial-document.utils';
import { getItemReceivedQty } from '../domain/order-math.utils';
import { loadPdfUnicodeFont, pdfSafe } from './pdf-font.utils';
import {
  renderFasonDetailPdf,
  renderMutabakatDetailPdf,
  type OrderDetailPdfInput,
  type SiparisDetailPdfData
} from './order-detail-pdf-builders.utils';

export type {
  FasonDetailPdfData,
  MutabakatDetailPdfData,
  OrderDetailPdfInput,
  SiparisDetailPdfData
} from './order-detail-pdf-builders.utils';

export function buildSiparisDetailPdfData(
  order: Siparis,
  cariName: string,
  cari?: Partial<Cari> | null,
  cleanNotes?: string
): SiparisDetailPdfData {
  const summary = computeOrderFinancialSummary(order);
  return {
    order,
    cariName,
    cari,
    getItemTotalWithVat: it =>
      computeLineFinancials(it, summary.isFinalized ? getItemReceivedQty(it) : it.quantity).netPayable,
    grossTotal: summary.payable.vatBaseTotal,
    vatTotal: summary.payable.vatTotal,
    tevkifatTotal: summary.payable.tevkifatTotal,
    netTotal: summary.payable.netPayable,
    cleanNotes
  };
}

function renderSiparisDetailPdf(
  doc: jsPDF,
  data: SiparisDetailPdfData,
  fontName: string,
  hasLoadedFont: boolean
): string {
  const s = (txt: string | undefined | null) => pdfSafe(txt, hasLoadedFont);
  const o = data.order;

  doc.setFont(fontName, 'bold');
  doc.setFontSize(20);
  doc.setTextColor(30, 41, 59);
  doc.text(s('SATIN ALMA SİPARİŞ FORMU'), 14, 20);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(s(`Tarih: ${o.date}`), 14, 28);
  doc.text(s(`Sipariş No: ${o.orderNo}`), 14, 33);
  doc.text(s(`Cari Sipariş No: ${o.cariOrderNo || '-'}`), 14, 38);
  doc.text(s(`Vade: ${o.vadeDays ? o.vadeDays + ' Gün' : 'Peşin'}`), 14, 43);

  doc.setTextColor(30, 41, 59);
  doc.setFont(fontName, 'bold');
  doc.setFontSize(12);
  doc.text(s('Tedarikçi Bilgileri:'), 14, 53);
  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(s(`${data.cariName}`), 14, 59);
  doc.text(s(`Vergi No: ${data.cari?.taxNo || 'Belirtilmedi'}`), 14, 64);
  doc.text(s(`Adres: ${data.cari?.address || 'Belirtilmedi'}`), 14, 69);

  const headers = [['Stok Kodu', 'Ürün Adı', 'Miktar', 'Birim Fiyat', 'KDV', 'Net Toplam'].map(s)];
  const rows = o.items.map(it => {
    const itemTotal = data.getItemTotalWithVat(it);
    return [
      s(it.productCode),
      s(it.productName),
      `${it.quantity}`,
      s(`${it.price.toLocaleString('tr-TR')} ${o.currency}`),
      `%${it.vatRate}`,
      s(`${itemTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ${o.currency}`)
    ];
  });

  autoTable(doc, {
    startY: 75,
    head: headers,
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [79, 70, 229], font: fontName },
    styles: { font: fontName, fontSize: 9 }
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 15;
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(s(`Brüt Toplam: ${data.grossTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ${o.currency}`), 110, finalY);
  doc.text(s(`KDV Toplamı: ${data.vatTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ${o.currency}`), 110, finalY + 6);

  let netLineY = finalY + 13;
  if (data.tevkifatTotal > 0) {
    doc.text(
      s(`Tevkifat (-): ${data.tevkifatTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ${o.currency}`),
      110,
      finalY + 12
    );
    netLineY = finalY + 19;
  }

  doc.setFont(fontName, 'bold');
  doc.setFontSize(12);
  doc.text(s(`Genel Toplam: ${data.netTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ${o.currency}`), 110, netLineY);

  doc.setFont(fontName, 'normal');
  if (data.cleanNotes) {
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(s(`Notlar: ${data.cleanNotes}`), 14, netLineY + 10);
  }

  const sigY = netLineY + 25;
  doc.setFontSize(10);
  doc.text(s('Teslim Eden / Onaylayan'), 25, sigY);
  doc.text('_______________________', 25, sigY + 5);
  doc.text(s('Alıcı / Satın Alma Sorumlusu'), 125, sigY);
  doc.text('_______________________', 125, sigY + 5);

  return `SIPARIS_${o.orderNo}.pdf`;
}

export async function generateOrderDetailPdf(input: OrderDetailPdfInput): Promise<void> {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  const hasLoadedFont = await loadPdfUnicodeFont(doc);
  const fontName = hasLoadedFont ? 'Roboto' : 'helvetica';
  doc.setFont(fontName, 'normal');

  let filename: string;
  if (input.type === 'siparis') {
    filename = renderSiparisDetailPdf(doc, input.data, fontName, hasLoadedFont);
  } else if (input.type === 'fason') {
    filename = renderFasonDetailPdf(doc, input.data, fontName, hasLoadedFont);
  } else {
    filename = renderMutabakatDetailPdf(doc, input.data, fontName, hasLoadedFont);
  }

  doc.save(filename);
}
