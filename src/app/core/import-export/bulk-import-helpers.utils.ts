import type { Cari, StokKarti } from '../../models';
import type { CsvImportPreviewResult, ReviewedStockCsvRow } from '../domain/csv-import-review.utils';
import { parseSafeNumber } from '../domain/currency.utils';

export type BulkImportType = 'stok' | 'cari';

export interface BulkImportFeedback {
  success: boolean;
  message: string;
  addedCount: number;
  updatedCount: number;
  progress: number;
  reviewRequiredCount?: number;
  rejectedCount?: number;
}

export interface BulkImportResult {
  feedback: BulkImportFeedback;
  stocks?: StokKarti[];
  cariler?: Cari[];
  stockPreview?: CsvImportPreviewResult<ReviewedStockCsvRow>;
}

export interface BulkStockInput {
  productCode?: string;
  productName: string;
  unit?: string;
  safetyStock?: unknown;
  initialQty?: unknown;
  notes?: string;
}

export interface BulkCariInput {
  name: string;
  phone?: string;
  address?: string;
  taxNo?: string;
}

export function parseBulkCsvTable(rawInput: string): { headers: string[]; rows: string[][] } {
  const lines = rawInput
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.length > 0);
  if (lines.length < 2) {
    throw new Error('CSV verisi başlık satırı ve en az bir veri satırı içermelidir.');
  }

  let separator = ';';
  if (lines[0].indexOf(';') === -1 && lines[0].indexOf(',') > -1) {
    separator = ',';
  }

  const headers = lines[0].split(separator).map(h => h.trim().replace(/^"|"$/g, ''));
  const rows: string[][] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(separator).map(c => c.trim().replace(/^"|"$/g, ''));
    if (cols.length >= headers.length) {
      rows.push(cols);
    }
  }
  return { headers, rows };
}

export function upsertStockRecords(
  existingStocks: StokKarti[],
  records: BulkStockInput[],
  caseInsensitiveCode: boolean
): { stocks: StokKarti[]; addedCount: number; updatedCount: number } {
  const currentStocks = [...existingStocks];
  let addedCount = 0;
  let updatedCount = 0;

  for (let i = 0; i < records.length; i++) {
    const item = records[i];
    if (!item.productName) continue;

    const code = item.productCode || '';
    const existingIdx = code
      ? currentStocks.findIndex(st =>
          caseInsensitiveCode
            ? st.productCode.toLowerCase() === code.toLowerCase()
            : st.productCode === code
        )
      : -1;

    if (existingIdx > -1) {
      const prev = currentStocks[existingIdx];
      currentStocks[existingIdx] = {
        ...prev,
        productName: item.productName,
        unit: item.unit || prev.unit || 'Adet',
        safetyStock: item.safetyStock !== undefined ? parseSafeNumber(item.safetyStock, 0) : prev.safetyStock,
        initialQty: item.initialQty !== undefined ? parseSafeNumber(item.initialQty, 0) : prev.initialQty,
        notes: item.notes || prev.notes
      };
      updatedCount++;
    } else {
      currentStocks.push({
        id: `st_card_${Math.floor(Math.random() * 1000000)}_${Date.now()}_${i}`,
        productCode: code || `STK-${Math.floor(Math.random() * 10000)}`,
        productName: item.productName,
        unit: item.unit || 'Adet',
        safetyStock: item.safetyStock !== undefined ? parseSafeNumber(item.safetyStock, 0) : 0,
        initialQty: item.initialQty !== undefined ? parseSafeNumber(item.initialQty, 0) : 0,
        notes: item.notes || ''
      });
      addedCount++;
    }
  }

  return { stocks: currentStocks, addedCount, updatedCount };
}

export function upsertCariRecords(
  existingCariler: Cari[],
  records: BulkCariInput[]
): { cariler: Cari[]; addedCount: number; updatedCount: number } {
  const currentCariler = [...existingCariler];
  let addedCount = 0;
  let updatedCount = 0;

  for (let i = 0; i < records.length; i++) {
    const item = records[i];
    if (!item.name) continue;

    const existingIdx = currentCariler.findIndex(
      c =>
        c.name.toLowerCase() === item.name.toLowerCase() ||
        Boolean(c.taxNo && item.taxNo && c.taxNo === item.taxNo)
    );

    if (existingIdx > -1) {
      const prev = currentCariler[existingIdx];
      currentCariler[existingIdx] = {
        ...prev,
        phone: item.phone || prev.phone,
        address: item.address || prev.address,
        taxNo: item.taxNo || prev.taxNo
      };
      updatedCount++;
    } else {
      currentCariler.push({
        id: `c_${Math.floor(Math.random() * 1000000)}_${Date.now()}_${i}`,
        name: item.name,
        phone: item.phone || '',
        address: item.address || '',
        taxNo: item.taxNo || ''
      });
      addedCount++;
    }
  }

  return { cariler: currentCariler, addedCount, updatedCount };
}
