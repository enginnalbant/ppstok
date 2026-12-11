import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { loadPdfUnicodeFont, pdfSafe } from '../../../core/pdf/pdf-font.utils';
import type { GeneratedReportRecord, StructuredReportDataset } from '../../../models';

export async function exportDatasetAsPdf(dataset: StructuredReportDataset): Promise<GeneratedReportRecord> {
  const doc = new jsPDF({ orientation: dataset.columns.length > 5 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const hasFont = await loadPdfUnicodeFont(doc);
  const s = (v: unknown) => pdfSafe(String(v ?? ''), hasFont);

  doc.setFontSize(14);
  doc.text(s(dataset.title), 40, 44);
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(s(`${dataset.subtitle} · ${dataset.generatedAt.slice(0, 16).replace('T', ' ')}`), 40, 62);

  let yPos = 84;
  if (dataset.kpis.length > 0) {
    const kpiLine = dataset.kpis.map(k => `${k.label}: ${k.value}`).join('   |   ');
    doc.setFontSize(10);
    doc.setTextColor(24);
    doc.text(s(kpiLine), 40, yPos);
    yPos += 20;
  }

  autoTable(doc, {
    startY: yPos,
    head: [dataset.columns.map(c => s(c))],
    body: dataset.rows.map(r => r.map(c => s(c))),
    styles: { font: hasFont ? 'Roboto' : 'helvetica', fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [24, 24, 27], textColor: 255 }
  });

  const fileName = `${dataset.templateId}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
  return {
    id: `rep_${Date.now().toString(36)}`,
    templateId: dataset.templateId,
    format: 'PDF',
    fileName,
    rowCount: dataset.rows.length,
    generatedAt: new Date().toISOString(),
    citations: dataset.citations
  };
}

export function exportDatasetAsExcel(dataset: StructuredReportDataset): GeneratedReportRecord {
  const wb = XLSX.utils.book_new();
  const kpiSheet = XLSX.utils.aoa_to_sheet([
    ['Rapor', dataset.title],
    ['Alt Başlık', dataset.subtitle],
    ['Tarih', dataset.generatedAt],
    [],
    ['KPI', 'Değer'],
    ...dataset.kpis.map(k => [k.label, k.value])
  ]);
  const dataSheet = XLSX.utils.aoa_to_sheet([dataset.columns, ...dataset.rows]);
  const citeSheet = XLSX.utils.aoa_to_sheet([['Doğrulanmış Kaynaklar'], ...dataset.citations.map(c => [c])]);

  XLSX.utils.book_append_sheet(wb, kpiSheet, 'Özet KPI');
  XLSX.utils.book_append_sheet(wb, dataSheet, 'Veri Tablosu');
  XLSX.utils.book_append_sheet(wb, citeSheet, 'Kaynaklar');

  const fileName = `${dataset.templateId}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return {
    id: `rep_${Date.now().toString(36)}`,
    templateId: dataset.templateId,
    format: 'EXCEL',
    fileName,
    rowCount: dataset.rows.length,
    generatedAt: new Date().toISOString(),
    citations: dataset.citations
  };
}
