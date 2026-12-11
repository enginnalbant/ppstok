import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { loadPdfUnicodeFont, pdfSafe } from './pdf-font.utils';
import {
  drawPlanningFormFooterAndSignatures,
  drawPlanningFormHeader,
  drawPlanningFormInfoCards,
  type PlanningFormPdfInput
} from './planning-form-pdf-sections.utils';

export type { PlanningFormPdfInput, PlanningFormPdfItem } from './planning-form-pdf-sections.utils';

function formatAmount(val: number): string {
  return val.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export async function generatePlanningFormPdf(input: PlanningFormPdfInput): Promise<void> {
  if (!input.supplier || !input.items || input.items.length === 0) return;

  const doc = new jsPDF('portrait');
  const hasLoadedFont = await loadPdfUnicodeFont(doc);
  const fontName = hasLoadedFont ? 'Roboto' : 'Helvetica';
  const s = (t: string | undefined | null) => pdfSafe(t, hasLoadedFont);
  const currency = input.currency || '₺';

  drawPlanningFormHeader(doc, input.groupId, fontName, hasLoadedFont);
  drawPlanningFormInfoCards(doc, input.supplier, fontName, hasLoadedFont);

  const tableHeaders = ['Malzeme Kodu', 'Malzeme Tanımı', 'Miktar', 'Birim Fiyat', 'Toplam Tutar'].map(s);
  const bodyData = input.items.map(it => [
    s(it.productCode || 'STK-GENEL'),
    s(it.productName || ''),
    s(`${it.quantity} Adet`),
    s(`${formatAmount(it.price)} ${currency}`),
    s(`${formatAmount(it.total)} ${currency}`)
  ]);

  bodyData.push(['', '', '', s('Ara Toplam (KDV Hariç):'), s(`${formatAmount(input.subtotal)} ${currency}`)]);
  bodyData.push(['', '', '', s('KDV (%20):'), s(`${formatAmount(input.vat)} ${currency}`)]);
  bodyData.push(['', '', '', s('Genel Toplam:'), s(`${formatAmount(input.grandTotal)} ${currency}`)]);

  autoTable(doc, {
    head: [tableHeaders],
    body: bodyData,
    startY: 83,
    styles: { fontSize: 8.5, font: fontName, cellPadding: 3 },
    headStyles: { fillColor: [24, 24, 27], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [252, 252, 252] },
    columnStyles: {
      0: { cellWidth: 35 },
      1: { cellWidth: 70 },
      2: { cellWidth: 22, halign: 'right' },
      3: { cellWidth: 28, halign: 'right' },
      4: { cellWidth: 27, halign: 'right' }
    },
    didParseCell: data => {
      const rowCount = bodyData.length;
      if (data.row.index >= rowCount - 3) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [244, 244, 245];
        if (data.row.index === rowCount - 1) {
          data.cell.styles.textColor = [16, 185, 129];
          data.cell.styles.fontSize = 9.5;
        }
      }
    }
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 160;
  drawPlanningFormFooterAndSignatures(doc, input.supplier, finalY, fontName, hasLoadedFont);

  doc.save(`Siparis_Teklif_Formu_${input.supplier.replace(/\s+/g, '_')}.pdf`);
}
