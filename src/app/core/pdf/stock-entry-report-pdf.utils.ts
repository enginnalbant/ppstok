import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { StockEntryReport } from '../aisrp/sessions/stock-entry-report.utils';
import { formatDateTr, loadPdfUnicodeFont, pdfSafe } from './pdf-font.utils';

export async function generateStockEntryReportPdf(report: StockEntryReport): Promise<void> {
  const doc = new jsPDF('p', 'mm', 'a4');
  const hasFont = await loadPdfUnicodeFont(doc);
  const font = hasFont ? 'Roboto' : 'helvetica';
  const s = (t: string | undefined | null) => pdfSafe(t, hasFont);
  const today = report.generatedAt.slice(0, 10);

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setFont(font, 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text(s('AUROLIS PPSTOK — STOK GİRİŞ RAPORU'), 14, 14);
  doc.setFont(font, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(s(`Dönem: ${report.rangeLabel}  |  Tarih: ${formatDateTr(today)} ${report.generatedAt.slice(11, 16)}`), 14, 22);

  autoTable(doc, {
    startY: 36,
    head: [[s('Toplam Giriş Fişi'), s('Benzersiz Stok Kalemi'), s('Toplam Giriş Adedi'), s('Güncel Canlı Stok')]],
    body: [[
      String(report.totalReceiptCount),
      String(report.uniqueProductCount),
      String(report.totalEnteredQty),
      String(report.totalCurrentLiveStock),
    ]],
    styles: { font, fontSize: 9, halign: 'center' },
    headStyles: { fillColor: [5, 150, 105] },
  });

  const y1 = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 62) + 8;
  doc.setFont(font, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(s('1. Stok Listesi & Ürün Bazlı Giriş Özeti'), 14, y1);

  autoTable(doc, {
    startY: y1 + 3,
    head: [[s('Stok Kodu'), s('Ürün Adı'), s('Barkod'), s('Giriş Sayısı'), s('Toplam Giriş'), s('Güncel Stok'), s('Son Fiş')]],
    body: report.productRows.map(r => [
      s(r.productCode),
      s(r.productName),
      s(r.barcode),
      String(r.entryCount),
      `${r.totalEnteredQty} ${s(r.unit)}`,
      `${r.currentStock} ${s(r.unit)}`,
      s(r.lastReceiptNo),
    ]),
    styles: { font, fontSize: 7.5 },
    headStyles: { fillColor: [30, 41, 59] },
  });

  const y2 = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120) + 8;
  doc.setFont(font, 'bold');
  doc.setFontSize(10);
  doc.text(s('2. Stok Giriş Hareketleri Detayı'), 14, y2);

  autoTable(doc, {
    startY: y2 + 3,
    head: [[s('Fiş No'), s('Tarih'), s('Stok Kodu'), s('Ürün Adı'), s('Giriş'), s('Önceki → Sonuç'), s('Not')]],
    body: report.entryLines.map(l => [
      s(l.receiptNumber),
      s(l.date),
      s(l.productCode),
      s(l.productName),
      `+${l.enteredQty} ${s(l.unit)}`,
      `${l.previousBalance ?? '-'} → ${l.resultingBalance ?? '-'}`,
      s(l.notes),
    ]),
    styles: { font, fontSize: 7.5 },
    headStyles: { fillColor: [79, 70, 229] },
  });

  doc.save(`Stok_Giris_Raporu_${today}.pdf`);
}
