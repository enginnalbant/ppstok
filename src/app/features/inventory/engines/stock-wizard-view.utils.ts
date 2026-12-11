import * as XLSX from 'xlsx';
import type { StokKarti } from '../../../models';
import {
  analyzeStockWizardText,
  detectBestDelimiter,
  type StockWizardParsedItem
} from '../../../core/import-export/stock-wizard-analyzer.utils';
import { detectHeaderColumns, isMetadataOrBannerRow } from '../../../core/import-export/stock-wizard-xlsx.utils';

export type WizardMatchCriteria = 'sku' | 'barcode' | 'name';
export type WizardSourceFormat = 'xlsx' | 'csv' | 'text' | null;

export interface WizardInputDiagnostics {
  formatLabel: string;
  columnCount: number;
  dataRowCount: number;
  isValidStructure: boolean;
  matchedCount: number;
  unmatchedCount: number;
  newRecordCount: number;
  detectedHeaders: string[];
  lineCount: number;
  previewItems: StockWizardParsedItem[];
}

function delimiterDisplayLabel(sep: string, sourceFormat?: WizardSourceFormat): string {
  if (sourceFormat === 'xlsx') return 'Excel (XLSX)';
  if (sep === '\t') return 'TSV (Tab)';
  if (sep === ';') return 'CSV (;)';
  if (sep === ',') return 'CSV (,)';
  return 'Metin';
}

export function analyzeWizardInputDiagnostics(
  rawInput: string,
  stockCards: StokKarti[],
  criteria: WizardMatchCriteria = 'sku',
  sourceFormat: WizardSourceFormat = null
): WizardInputDiagnostics {
  const lines = rawInput.split(/\r?\n/);
  const nonEmpty = lines.map(l => l.trim()).filter(Boolean);
  if (nonEmpty.length === 0) {
    return {
      formatLabel: 'Bekleniyor', columnCount: 0, dataRowCount: 0, isValidStructure: false,
      matchedCount: 0, unmatchedCount: 0, newRecordCount: 0, detectedHeaders: [], lineCount: Math.max(3, lines.length), previewItems: []
    };
  }

  const sep = detectBestDelimiter(nonEmpty);
  const rows = nonEmpty.map(l => l.split(sep).map(c => c.trim()));
  const colMap = detectHeaderColumns(rows);
  const columnCount = Math.max(...rows.map(r => r.length));
  const dataStart = colMap ? colMap.headerRowIndex + 1 : 0;
  const dataRows = rows.slice(dataStart).filter(r => r.length >= 2 && !isMetadataOrBannerRow(r));
  const parsed = analyzeByCriteria(rawInput, stockCards, criteria);
  const matchedCount = parsed.filter(p => p.found).length;
  const unmatchedCount = parsed.filter(p => !p.found).length;
  const newRecordCount = parsed.filter(p => !p.found && p.isNewRecord).length;

  return {
    formatLabel: delimiterDisplayLabel(sep, sourceFormat), columnCount, dataRowCount: dataRows.length,
    isValidStructure: columnCount >= 2 && parsed.length > 0, matchedCount, unmatchedCount, newRecordCount,
    detectedHeaders: colMap?.detectedLabels ?? [], lineCount: Math.max(3, lines.length), previewItems: parsed
  };
}

export function analyzeByCriteria(
  rawInput: string,
  stockCards: StokKarti[],
  criteria: WizardMatchCriteria = 'sku'
): StockWizardParsedItem[] {
  const base = analyzeStockWizardText(rawInput, stockCards);
  if (criteria === 'sku') return base;
  return base.map(item => {
    if (criteria === 'barcode' && item.found && item.card && !item.card.barcode) {
      return {
        ...item,
        found: false,
        card: null,
        delta: item.newQty,
        currentQty: 0,
        matchSource: 'new',
        isNewRecord: Boolean(item.productCode || item.productName)
      };
    }
    return item;
  });
}

export function filterParsedWizardItems(items: StockWizardParsedItem[], query: string): StockWizardParsedItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    i => i.productCode.toLowerCase().includes(q) || i.productName.toLowerCase().includes(q) || i.barcode.toLowerCase().includes(q)
  );
}

export function buildSampleWizardCsv(stockCards: StokKarti[]): string {
  const header = 'ID;Stok Kodu;Ürün Adı;Ana Depo;Düzenle';
  const rows = stockCards.slice(0, 3).map((s, idx) =>
    `${idx + 101};${s.productCode};${s.productName.replace(/;/g, ',')};${s.initialQty || 10};Evet`
  );
  if (rows.length === 0) {
    rows.push('123;STK-001;Alüminyum Pilates Reformer;12;Evet', '124;STK-002;Ahşap Pilates Reformer;8;Evet');
  }
  return [header, ...rows].join('\n');
}

export function downloadSampleWizardCsvFile(stockCards: StokKarti[]): void {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + buildSampleWizardCsv(stockCards)], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Ornek_Toplu_Stok_Sablonu.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function downloadSampleWizardXlsxFile(stockCards: StokKarti[]): void {
  const sampleRows: (string | number)[][] = [
    ['Port Pilates - Portal', '', '', '', ''],
    ['ID', 'Stok Kodu', 'Ürün Adı', 'Ana Depo', 'Düzenle']
  ];
  const baseCards = stockCards.slice(0, 3);
  if (baseCards.length > 0) {
    baseCards.forEach((s, idx) => sampleRows.push([idx + 101, s.productCode, s.productName, s.initialQty || 10, 'Düzenle']));
  } else {
    sampleRows.push([101, 'STK-001', 'Alüminyum Pilates Reformer', 12, 'Düzenle']);
    sampleRows.push([102, 'STK-002', 'Ahşap Pilates Reformer', 8, 'Düzenle']);
  }
  const ws = XLSX.utils.aoa_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Stok Listesi');
  XLSX.writeFile(wb, 'Ornek_Port_Pilates_Stok.xlsx');
}
