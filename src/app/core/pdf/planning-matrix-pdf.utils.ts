import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { loadPdfUnicodeFont, pdfSafe } from './pdf-font.utils';
import {
  buildPlanningMatrixTableData,
  shortenSupplierName,
  type PlanningMatrixPdfInput
} from './planning-matrix-pdf-rows.utils';

export type { PlanningMatrixPdfInput } from './planning-matrix-pdf-rows.utils';

export async function generatePlanningMatrixPdf(input: PlanningMatrixPdfInput): Promise<void> {
  const { activeGroup, suppliers } = input;
  if (!activeGroup) return;

  const doc = new jsPDF('landscape');
  const hasLoadedFont = await loadPdfUnicodeFont(doc);
  const fontName = hasLoadedFont ? 'Roboto' : 'Helvetica';
  const s = (t: string | undefined | null) => pdfSafe(t, hasLoadedFont);

  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, 297, 32, 'F');

  doc.setFont(fontName, 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text(s('FİYAT TEKLİFİ'), 14, 13);

  const shortSuppliers = suppliers.map(sup => shortenSupplierName(sup));
  const supplierLine = shortSuppliers.length > 0 ? shortSuppliers.join(' - ') : '-';
  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(161, 161, 170);
  doc.text(s(supplierLine), 14, 20);

  doc.setFillColor(16, 185, 129);
  doc.rect(14, 24, 60, 1.5, 'F');

  doc.setFont(fontName, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(228, 228, 231);
  const planText = s(`Plan: ${activeGroup.title}`);
  const dateText = s(`Tarih: ${activeGroup.plannedDate || '23.06.2026'}  |  Birim: ${activeGroup.currency || '₺'}`);
  doc.text(planText, 283 - doc.getTextWidth(planText), 13);
  doc.text(dateText, 283 - doc.getTextWidth(dateText), 19);

  const { headers, bodyData } = buildPlanningMatrixTableData(input, hasLoadedFont);

  autoTable(doc, {
    head: [headers],
    body: bodyData,
    startY: 38,
    styles: { fontSize: 7, font: fontName, cellPadding: 2 },
    headStyles: { fillColor: [39, 39, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    didParseCell: data => {
      const totalRowsCount = 3;
      const isTotalRow = data.row.index >= bodyData.length - totalRowsCount;
      if (isTotalRow) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [244, 244, 245];
        if (data.row.index === bodyData.length - 1) {
          data.cell.styles.fillColor = [228, 228, 231];
        }
      }
    },
    didDrawCell: data => {
      if (
        data.column.index === headers.length - 2 &&
        data.row.section === 'body' &&
        data.row.index < bodyData.length - 3
      ) {
        const targetDoc = data.doc;
        const pillW = 7;
        const pillH = 3.5;
        const pillX = data.cell.x + data.cell.width - pillW - 1.5;
        const pillY = data.cell.y + 1.5;

        targetDoc.setFillColor(244, 244, 245);
        targetDoc.roundedRect(pillX, pillY, pillW, pillH, 0.5, 0.5, 'F');

        targetDoc.setFont(fontName, 'normal');
        targetDoc.setFontSize(5);
        targetDoc.setTextColor(113, 113, 122);
        targetDoc.text('%20', pillX + 1.2, pillY + 2.5);
      }
    }
  });

  doc.save(`Teklif_Karsilastirma_Matrisi_${activeGroup.title.replace(/\s+/g, '_')}.pdf`);
}
