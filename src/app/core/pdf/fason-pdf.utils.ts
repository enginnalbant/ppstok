import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SubcontractingWork } from '../../models';
import { loadPdfUnicodeFont, pdfSafe } from './pdf-font.utils';

export async function generateFasonReportPdf(
  title: string,
  subtitle: string,
  items: SubcontractingWork[],
  filename: string
): Promise<void> {
  const doc = new jsPDF('landscape');
  const hasLoadedFont = await loadPdfUnicodeFont(doc);
  const fontName = hasLoadedFont ? 'Roboto' : 'Helvetica';
  const s = (t: string | undefined | null) => pdfSafe(t, hasLoadedFont);

  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, 297, 36, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 35, 297, 1.5, 'F');

  doc.setFont(fontName, 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text(s(title), 14, 15);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(161, 161, 170);
  doc.text(s(subtitle), 14, 22);

  const headers = [
    'Gittiği Yer ve Tarih',
    'Giden Ürün',
    'Adedi',
    'Gelen Ürün Adedi',
    'Geliş Tarihi',
    'Yapılan İşlem',
    'Fiyat',
    'Açıklama'
  ].map(s);

  const rows = items.map(w => [
    s(`${w.subcontractorName || '-'}\n${w.sentDate || '-'}`),
    s(w.productName || '-'),
    s((w.quantity || 0).toString()),
    s((w.receivedQty || 0).toString()),
    s(w.receivedDate || '-'),
    s(w.status || '-'),
    s(w.price != null ? `${w.price} ${w.currency || '₺'}` : '-'),
    s(w.notes || '-')
  ]);

  autoTable(doc, {
    head: [headers],
    body: rows,
    startY: 42,
    styles: { font: fontName, fontSize: 8 },
    headStyles: { fillColor: [63, 63, 70], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [244, 244, 245] },
    bodyStyles: { textColor: 50 },
    margin: { top: 42 }
  });

  doc.save(filename);
}
