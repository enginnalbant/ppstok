import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { loadPdfUnicodeFont, pdfSafe } from './pdf-font.utils';

export interface StockWizardPdfItem {
  found: boolean;
  isNewRecord?: boolean;
  productCode: string;
  productName: string;
  barcode: string;
  unit: string;
  currentQty: number;
  newQty: number;
  delta: number;
}

export interface StockWizardPdfInput {
  items: StockWizardPdfItem[];
  personel?: string;
  notes?: string;
}

export async function generateStockWizardPdf(input: StockWizardPdfInput): Promise<void> {
  if (!input.items || input.items.length === 0) return;

  const doc = new jsPDF('landscape');
  const hasLoadedFont = await loadPdfUnicodeFont(doc);
  const fontName = hasLoadedFont ? 'Roboto' : 'Helvetica';
  const s = (t: string | undefined | null) => pdfSafe(t, hasLoadedFont);
  const today = new Date().toISOString().split('T')[0];

  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, 297, 36, 'F');

  doc.setFont(fontName, 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text(s('TOPLU STOK GÜNCELLEME RAPORU'), 14, 15);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(200, 200, 200);
  doc.text(s(`Rapor Tarihi: ${today}   |   Güncelleyen: ${input.personel || 'Sistem'}`), 14, 22);
  doc.text(s(`Açıklama Notu: ${input.notes || 'Belirtilmedi'}`), 14, 28);

  const columns = [
    s('Durum'),
    s('Stok Kodu'),
    s('Stok Adı'),
    s('Barkod'),
    s('Birim'),
    s('Eski Miktar'),
    s('Yeni Miktar'),
    s('Değişim')
  ];

  const body = input.items.map(item => [
    s(item.found ? 'Eşleşti' : item.isNewRecord ? 'Yeni Kayıt' : 'Bulunamadı'),
    s(item.productCode),
    s(item.productName),
    s(item.barcode),
    s(item.unit),
    String(item.currentQty),
    String(item.newQty),
    item.delta > 0 ? `+${item.delta}` : String(item.delta)
  ]);

  autoTable(doc, {
    head: [columns],
    body,
    startY: 42,
    theme: 'striped',
    headStyles: {
      fillColor: [39, 39, 42],
      textColor: [255, 255, 255],
      font: fontName,
      fontStyle: 'bold',
      fontSize: 9
    },
    bodyStyles: {
      font: fontName,
      fontSize: 8.5
    },
    columnStyles: {
      0: { cellWidth: 25 },
      1: { cellWidth: 35 },
      2: { cellWidth: 85 },
      3: { cellWidth: 35 },
      4: { cellWidth: 20 },
      5: { cellWidth: 25, halign: 'right' },
      6: { cellWidth: 25, halign: 'right' },
      7: { cellWidth: 25, halign: 'right' }
    },
    didDrawPage: data => {
      const pageCount = doc.getNumberOfPages();
      doc.setFont(fontName, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);
      doc.text(s(`Sayfa ${data.pageNumber} / ${pageCount}   |   Sinerji ERP Zekası`), 14, 200);
    }
  });

  doc.save(`Stok_Guncelleme_Raporu_${today}.pdf`);
}
