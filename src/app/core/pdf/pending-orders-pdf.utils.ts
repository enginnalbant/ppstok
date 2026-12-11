import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { loadPdfUnicodeFont, pdfSafe } from './pdf-font.utils';
import {
  buildPendingOrderRows,
  PENDING_ORDER_COLUMNS,
  type PendingOrdersPdfInput
} from './pending-orders-pdf-rows.utils';

export type { PendingOrdersPdfInput } from './pending-orders-pdf-rows.utils';

export async function generatePendingOrdersPdf(input: PendingOrdersPdfInput): Promise<void> {
  const doc = new jsPDF('l', 'mm', 'a4');
  const hasLoadedFont = await loadPdfUnicodeFont(doc);
  const fontName = hasLoadedFont ? 'Roboto' : 'helvetica';
  if (!hasLoadedFont) {
    doc.setFont('helvetica', 'normal');
  }
  const s = (text: string | undefined | null) => pdfSafe(text, hasLoadedFont);

  const { sortedOrders, rawRows, pendingKalemCount } = buildPendingOrderRows(input, hasLoadedFont);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  const titleText = s('BEKLEYEN SİPARİŞLER RAPORU');
  doc.text(titleText, (297 - doc.getTextWidth(titleText)) / 2, 18);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(113, 113, 122);
  const today = new Date();
  const dateFormatted = `${today.toLocaleDateString('tr-TR')} ${today.toLocaleTimeString('tr-TR')}`;
  const dateText = s(`Rapor Tarihi: ${dateFormatted}`);
  doc.text(dateText, 297 - 10 - doc.getTextWidth(dateText), 24);

  let filterMeta = '';
  if (input.selectedCariFilter && input.selectedCariFilter !== 'ALL') {
    filterMeta += `Cari Filtresi: ${input.getCariName(input.selectedCariFilter)} | `;
  }
  if (input.searchQuery && input.searchQuery.trim() !== '') {
    filterMeta += `Arama Kelimesi: "${input.searchQuery.trim()}" | `;
  }
  if (filterMeta) {
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    doc.text(s(`Filtreler: ${filterMeta.slice(0, -3)}`), 10, 29);
  }

  const summaryY = filterMeta ? 33 : 28;
  doc.setFillColor(244, 244, 245);
  doc.roundedRect(10, summaryY, 277, 10, 1.2, 1.2, 'F');

  doc.setFont(fontName, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  doc.text(s('RAPOR BİLGİLENDİRME ÖZETİ'), 14, summaryY + 6.5);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(39, 39, 42);
  doc.text(
    s(`Aktif Sipariş Grubu: ${sortedOrders.length} Adet   |   Toplam Bekleyen Satır: ${pendingKalemCount} Kalem`),
    70,
    summaryY + 6.5
  );

  const columns = PENDING_ORDER_COLUMNS.map(col => s(col));
  const finalBodyRows = rawRows.map(rArray => rArray.map(cellText => s(cellText)));

  autoTable(doc, {
    startY: summaryY + 23,
    head: [columns],
    body: finalBodyRows,
    theme: 'striped',
    headStyles: {
      fillColor: [24, 24, 27],
      textColor: [255, 255, 255],
      font: fontName,
      fontStyle: 'bold',
      fontSize: 7.2,
      halign: 'left',
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 18, fontStyle: 'bold' },
      1: { cellWidth: 14 },
      2: { cellWidth: 32 },
      3: { cellWidth: 38 },
      4: { halign: 'right', cellWidth: 14 },
      5: { halign: 'right', cellWidth: 16 },
      6: { halign: 'center', cellWidth: 16 },
      7: { halign: 'center', cellWidth: 22 },
      8: { halign: 'right', cellWidth: 14 },
      9: { halign: 'right', cellWidth: 14, fontStyle: 'bold', textColor: [225, 29, 72] },
      10: { halign: 'right', cellWidth: 22, fontStyle: 'bold' },
      11: { cellWidth: 67 }
    },
    styles: {
      font: fontName,
      fontSize: 6.8,
      cellPadding: 2,
      textColor: [63, 63, 70]
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250]
    },
    margin: { left: 10, right: 10 },
    didParseCell: (data: any) => {
      const isSummaryRow = data.row.raw[3] !== '' && data.row.raw[4] === '' && data.row.raw[10] !== '';
      const isEmptySpacer = data.row.raw.every((val: any) => val === '');

      if (isEmptySpacer) {
        data.cell.styles.fillColor = [255, 255, 255];
        data.cell.styles.fontSize = 2;
        data.cell.contentHeight = 3.5;
        data.cell.styles.lineWidth = 0;
        data.cell.styles.lineColor = [255, 255, 255];
      } else if (isSummaryRow) {
        data.cell.styles.fillColor = [244, 244, 245];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = [24, 24, 27];
        const cellVal = data.row.raw[3] || '';
        if (cellVal.includes('NET TOPLAMI')) {
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.textColor = [4, 120, 87];
        }
      }
    },
    didDrawPage: data => {
      const pageCount = (doc as any).internal.getNumberOfPages();
      doc.setFont(fontName, 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(161, 161, 170);
      const footerPageStr = s(`Sayfa ${data.pageNumber} / ${pageCount}`);
      doc.text(footerPageStr, 287 - doc.getTextWidth(footerPageStr), 202);
    }
  });

  doc.save(`BEKLEYEN SİPARİŞLER - ${today.toISOString().split('T')[0]}.pdf`);
}
