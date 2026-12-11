import type { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Cari, MutabakatRecord, Siparis, SiparisKalem, SubcontractingWork } from '../../models';
import { pdfSafe } from './pdf-font.utils';

export interface SiparisDetailPdfData {
  order: Siparis;
  cariName: string;
  cari?: Partial<Cari> | null;
  getItemTotalWithVat: (item: SiparisKalem) => number;
  grossTotal: number;
  vatTotal: number;
  tevkifatTotal: number;
  netTotal: number;
  cleanNotes?: string;
}

export interface FasonDetailPdfData {
  work: SubcontractingWork;
}

export interface MutabakatDetailPdfData {
  record: MutabakatRecord;
  cariName: string;
  cari?: Partial<Cari> | null;
}

export type OrderDetailPdfInput =
  | { type: 'siparis'; data: SiparisDetailPdfData }
  | { type: 'fason'; data: FasonDetailPdfData }
  | { type: 'mutabakat'; data: MutabakatDetailPdfData };

function drawSignatureBlock(
  doc: jsPDF,
  leftLabel: string,
  rightLabel: string,
  sigY: number,
  s: (t: string | undefined | null) => string
): void {
  doc.text(s(leftLabel), 25, sigY);
  doc.text('_______________________', 25, sigY + 5);
  doc.text(s(rightLabel), 125, sigY);
  doc.text('_______________________', 125, sigY + 5);
}

export function renderFasonDetailPdf(
  doc: jsPDF,
  data: FasonDetailPdfData,
  fontName: string,
  hasLoadedFont: boolean
): string {
  const s = (txt: string | undefined | null) => pdfSafe(txt, hasLoadedFont);
  const w = data.work;

  doc.setFont(fontName, 'bold');
  doc.setFontSize(20);
  doc.setTextColor(30, 41, 59);
  doc.text(s('FASON SEVK VE ÜRETİM İRSALİYESİ'), 14, 20);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(s(`Sevk Tarihi: ${w.sentDate}`), 14, 28);
  doc.text(s(`Genel Fason No: ${w.fasonNo || '-'}`), 14, 33);
  doc.text(s(`Cari Fason No: ${w.cariFasonNo || '-'}`), 14, 38);
  doc.text(s(`Beklenen Teslim Tarihi: ${w.expectedDate}`), 14, 43);

  doc.setTextColor(30, 41, 59);
  doc.setFont(fontName, 'bold');
  doc.setFontSize(12);
  doc.text(s('Fasoncu Firma Bilgileri:'), 14, 53);
  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(s(`${w.subcontractorName}`), 14, 59);
  doc.text(s(`Durumu: ${w.status}`), 14, 64);
  doc.text(s(`Teslim Alınan Miktar: ${w.receivedQty || '-'}`), 14, 69);

  const headers = [['Fason No', 'Ürün Kodu', 'Ürün Adı', 'Sevk Edilen Miktar', 'Teslim Alınan Miktar', 'Durum'].map(s)];
  const rows = [[s(w.fasonNo || ''), s(w.productCode), s(w.productName), `${w.quantity}`, `${w.receivedQty || 0}`, s(w.status)]];

  autoTable(doc, {
    startY: 75,
    head: headers,
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: [219, 39, 119], font: fontName },
    styles: { font: fontName, fontSize: 9 }
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 15;
  doc.setFontSize(10);
  doc.text(s(`Notlar: ${w.notes || 'Belirtilmedi'}`), 14, finalY);
  drawSignatureBlock(doc, 'Sevk Eden Sorumlu', 'Fasoncu Teslim Alan', finalY + 35, s);

  return `FASON_IRSALIYE_${w.fasonNo}.pdf`;
}

export function renderMutabakatDetailPdf(
  doc: jsPDF,
  data: MutabakatDetailPdfData,
  fontName: string,
  hasLoadedFont: boolean
): string {
  const s = (txt: string | undefined | null) => pdfSafe(txt, hasLoadedFont);
  const m = data.record;
  const cariName = data.cariName;

  doc.setFont(fontName, 'bold');
  doc.setFontSize(20);
  doc.setTextColor(30, 41, 59);
  doc.text(s('CARİ HESAP MUTABAKAT MEKTUBU'), 14, 20);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(s(`Tarih: ${m.updateDate}`), 14, 28);
  doc.text(s(`Dönem: ${m.period}`), 14, 33);
  doc.text(s(`Veritabanı Kayıt No: ${m.id}`), 14, 38);

  doc.setTextColor(30, 41, 59);
  doc.setFont(fontName, 'bold');
  doc.setFontSize(12);
  doc.text(s('Muhatap Cari Firma Bilgileri:'), 14, 48);
  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(s(`${cariName}`), 14, 54);
  doc.text(s(`Vergi No: ${data.cari?.taxNo || 'Belirtilmedi'}`), 14, 59);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(s('Mutabakat Özeti ve Bakiye Karşılaştırması:'), 14, 69);

  const headers = [['Açıklama', 'Bizim Kayıtlarımız', 'Karşı Taraf Kayıtları', 'Fark', 'Mutabakat Durumu'].map(s)];
  const rows = [[
    s(`${m.period} Cari Mutabakatı`),
    s(`${m.ourBalance.toLocaleString('tr-TR')} TL`),
    s(`${m.supplierBalance.toLocaleString('tr-TR')} TL`),
    s(`${(m.ourBalance - m.supplierBalance).toLocaleString('tr-TR')} TL`),
    s(m.status)
  ]];

  autoTable(doc, {
    startY: 75,
    head: headers,
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], font: fontName },
    styles: { font: fontName, fontSize: 9 }
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 15;
  doc.setFont(fontName, 'normal');
  doc.setFontSize(10);
  doc.text(
    s(
      `Sayın Yetkili,\n\nYukarıda belirtilen dönem sonu itibariyle firmamız kayıtlarındaki bakiye ile sizdeki bakiye karşılaştırılmıştır.\nMutabakat sonucumuz: [ ${m.status} ]\n\nİlgili bakiyenin doğruluğunu onaylıyorsanız lütfen bu mektubu imzalayarak tarafımıza iletiniz.\n\nSaygılarımızla.`
    ),
    14,
    finalY
  );
  drawSignatureBlock(doc, 'Kaşe & İmza (Bizim Firma)', 'Onaylayan Kaşe & İmza (Cari)', finalY + 50, s);

  return `MUTABAKAT_${m.period}_${cariName.substring(0, 10)}.pdf`;
}
