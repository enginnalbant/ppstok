import type { jsPDF } from 'jspdf';
import { pdfSafe } from './pdf-font.utils';

export interface PlanningFormPdfItem {
  productName: string;
  productCode?: string;
  quantity: number;
  price: number;
  total: number;
}

export interface PlanningFormPdfInput {
  supplier: string;
  groupId: string;
  currency?: string;
  items: PlanningFormPdfItem[];
  subtotal: number;
  vat: number;
  grandTotal: number;
}

export function drawPlanningFormHeader(
  doc: jsPDF,
  groupId: string,
  fontName: string,
  hasLoadedFont: boolean
): void {
  const s = (t: string | undefined | null) => pdfSafe(t, hasLoadedFont);

  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 35, 210, 1.5, 'F');

  doc.setFont(fontName, 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text(s('SİNERJİ SATIN ALMA GRUBU'), 14, 14);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(161, 161, 170);
  doc.text(s('Sipariş ve Teklif Yönetim Karar Destek Sistemi'), 14, 20);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  const docTitle = s('SİPARİŞ TEKLİF FORMU');
  doc.text(docTitle, 196 - doc.getTextWidth(docTitle), 14);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(228, 228, 231);
  const dateStr = s('Tarih: 23.06.2026');
  const refStr = s(`Ref No: SA-TEKLIF-${groupId}`);
  doc.text(dateStr, 196 - doc.getTextWidth(dateStr), 20);
  doc.text(refStr, 196 - doc.getTextWidth(refStr), 26);
}

export function drawPlanningFormInfoCards(
  doc: jsPDF,
  supplier: string,
  fontName: string,
  hasLoadedFont: boolean
): void {
  const s = (t: string | undefined | null) => pdfSafe(t, hasLoadedFont);
  const startYInfo = 46;

  doc.setFillColor(250, 250, 250);
  doc.roundedRect(14, startYInfo, 88, 32, 1.5, 1.5, 'F');
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.2);
  doc.roundedRect(14, startYInfo, 88, 32, 1.5, 1.5, 'S');

  doc.setFont(fontName, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(63, 63, 70);
  doc.text(s('ALICI FİRMA BİLGİLERİ'), 18, startYInfo + 6);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text(s('Sinerji Endüstriyel Co. A.Ş.'), 18, startYInfo + 12);
  doc.text(s('Satınalma ve Tedarik Zinciri Direktörlüğü'), 18, startYInfo + 17);
  doc.text(s('Merkez Ofis, İstanbul, Türkiye'), 18, startYInfo + 22);
  doc.text(s('E-posta: procurement@sinerji.com'), 18, startYInfo + 27);

  doc.setFillColor(240, 253, 250);
  doc.roundedRect(108, startYInfo, 88, 32, 1.5, 1.5, 'F');
  doc.setDrawColor(204, 251, 241);
  doc.roundedRect(108, startYInfo, 88, 32, 1.5, 1.5, 'S');

  doc.setFont(fontName, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(13, 148, 136);
  doc.text(s('MUHATAP TEDARİKÇİ / CARİ'), 112, startYInfo + 6);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(24, 24, 27);
  doc.text(s(supplier.toUpperCase()), 112, startYInfo + 12);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  doc.text(s('Tedarikçi Kodu: CARİ-YÖNETİM-ONAYLI'), 112, startYInfo + 17);
  doc.text(s('Ödeme Vadesi: Sözleşme Şartları Geçerlidir'), 112, startYInfo + 22);
  doc.text(s('İlgili Birim: Kurumsal Satış Temsilciliği'), 112, startYInfo + 27);
}

export function drawPlanningFormFooterAndSignatures(
  doc: jsPDF,
  supplier: string,
  finalY: number,
  fontName: string,
  hasLoadedFont: boolean
): void {
  const s = (t: string | undefined | null) => pdfSafe(t, hasLoadedFont);

  doc.setFont(fontName, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text(
    s('* Bu belge dijital karar destek mekanizması üzerinden otomatik olarak tanzim edilmiştir.'),
    14,
    finalY + 12
  );

  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.line(14, finalY + 24, 94, finalY + 24);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(63, 63, 70);
  doc.text(s('Sinerji Satın Alma Sorumlusu'), 14, finalY + 29);
  doc.setFont(fontName, 'normal');
  doc.text(s('Kaşe & Islak İmza Alanı'), 14, finalY + 34);

  doc.line(116, finalY + 24, 196, finalY + 24);
  doc.setFont(fontName, 'bold');
  doc.text(s(`${supplier} Yetkilisi`), 116, finalY + 29);
  doc.setFont(fontName, 'normal');
  doc.text(s('Kaşe & Islak İmza Alanı'), 116, finalY + 34);

  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont(fontName, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(161, 161, 170);
    doc.text(
      s(`Sipariş Teklif Raporu  |  Sinerji Satın Alma Karar Destek Masası  |  Sayfa ${i} / ${totalPages}`),
      14,
      287
    );
  }
}
