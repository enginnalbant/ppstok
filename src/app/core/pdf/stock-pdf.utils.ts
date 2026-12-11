import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { StockReportSummary } from '../domain/stock-analytics.utils';
import { formatDateTr, loadPdfUnicodeFont, pdfSafe } from './pdf-font.utils';

export interface StockReportPdfInput {
  summary: StockReportSummary;
  rangeDays: number;
  todayIsoDate: string;
  activeCount: number;
  criticalCount: number;
  stocks: {
    productCode?: string;
    productName: string;
    currentStock: number;
    unit: string;
    safetyStock: number;
    isCritical: boolean;
  }[];
}

export async function generateStockReportPdf(input: StockReportPdfInput): Promise<void> {
  const doc = new jsPDF('p', 'mm', 'a4');
  const hasLoadedFont = await loadPdfUnicodeFont(doc);
  const fontName = hasLoadedFont ? 'Roboto' : 'helvetica';
  const s = (t: string | undefined | null) => pdfSafe(t, hasLoadedFont);
  const rangeLabel = input.rangeDays === 0 ? 'Tüm Zamanlar' : `Son ${input.rangeDays} Gün`;

  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setFont(fontName, 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text(s('STOK VE ENVANTER RAPORU'), 14, 15);
  doc.setFont(fontName, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(180, 180, 190);
  doc.text(s(`Dönem: ${rangeLabel} | Tarih: ${formatDateTr(input.todayIsoDate)}`), 14, 23);

  autoTable(doc, {
    startY: 38,
    head: [[s('Gösterge'), s('Değer')]],
    body: [
      [
        s('Toplam Envanter Değeri'),
        s(`${input.summary.totalInventoryValue.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺`)
      ],
      [s('Aktif Stok Kalemi'), `${input.activeCount}`],
      [s('Kritik Seviyedeki Ürünler'), `${input.criticalCount}`],
      [s('Hareket Görmeyen (Ölü) Stok'), `${input.summary.deadStockCount}`]
    ],
    styles: { font: fontName, fontSize: 9 },
    headStyles: { fillColor: [63, 63, 70] }
  });

  const nextY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 80) + 10;
  autoTable(doc, {
    startY: nextY,
    head: [[s('Ürün Kodu'), s('Ürün Adı'), s('Mevcut Stok'), s('Emniyet'), s('Durum')]],
    body: input.stocks.map(st => [
      s(st.productCode || '-'),
      s(st.productName),
      `${st.currentStock} ${s(st.unit)}`,
      `${st.safetyStock}`,
      s(st.isCritical ? 'KRİTİK' : 'GÜVENLİ')
    ]),
    styles: { font: fontName, fontSize: 8 },
    headStyles: { fillColor: [79, 70, 229] }
  });

  doc.save(`Stok_Envanter_Raporu_${input.todayIsoDate}.pdf`);
}
