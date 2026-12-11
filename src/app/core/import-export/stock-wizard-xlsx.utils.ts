import * as XLSX from 'xlsx';
import { wasmNormalizeTurkish } from '../wasm/wasm-text';

export interface WizardColumnMap {
  headerRowIndex: number;
  codeCol: number;
  nameCol: number;
  qtyCol: number;
  barcodeCol: number;
  unitCol: number;
  detectedLabels: string[];
}

export interface ParsedXlsxResult {
  text: string;
  sheetName: string;
  rowCount: number;
}

const SPREADSHEET_EXT_RE = /\.(xlsx|xls|xlsm|xlsb|ods)$/i;
const CODE_HEADERS = new Set(['stok kodu', 'urun kodu', 'sku', 'kod', 'product code']);
const NAME_HEADERS = new Set(['urun adi', 'stok adi', 'urun', 'product name', 'malzeme adi']);
const QTY_HEADERS = new Set(['ana depo', 'mevcut stok', 'stok adedi', 'stok miktari', 'miktar', 'adet', 'stok', 'bakiye']);

export function isSpreadsheetFileName(fileName: string): boolean {
  return SPREADSHEET_EXT_RE.test((fileName || '').trim());
}

export function normalizeHeaderText(str: string): string {
  if (!str) return '';
  const base =
    wasmNormalizeTurkish(str) ??
    str.trim().replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase().replace(/\s+/g, ' ');
  return base
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parseStockQuantity(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const match = text.match(/-?\d+(?:[.,]\d+)*/);
  if (!match) return null;
  let token = match[0];
  const hasDot = token.includes('.');
  const hasComma = token.includes(',');

  if (hasDot && hasComma) {
    token = token.lastIndexOf(',') > token.lastIndexOf('.')
      ? token.replace(/\./g, '').replace(',', '.')
      : token.replace(/,/g, '');
  } else if (hasComma) {
    const parts = token.split(',');
    token = parts.length === 2 && parts[1].length <= 2 ? `${parts[0]}.${parts[1]}` : token.replace(/,/g, '');
  } else if (hasDot) {
    const parts = token.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].replace('-', '').length >= 1)) {
      token = token.replace(/\./g, '');
    }
  }
  const parsed = Number(token);
  return Number.isFinite(parsed) ? parsed : null;
}

function classifyHeaderCell(norm: string): 'code' | 'name' | 'qty' | 'barcode' | 'unit' | null {
  if (!norm) return null;
  if (CODE_HEADERS.has(norm)) return 'code';
  if (NAME_HEADERS.has(norm)) return 'name';
  if (QTY_HEADERS.has(norm)) return 'qty';
  if (norm === 'barkod' || norm === 'barcode') return 'barcode';
  if (norm === 'birim' || norm === 'unit') return 'unit';
  return null;
}

export function detectHeaderColumns(rows: string[][]): WizardColumnMap | null {
  const scanLimit = Math.min(rows.length, 15);
  for (let rowIdx = 0; rowIdx < scanLimit; rowIdx++) {
    const row = rows[rowIdx];
    let codeCol = -1, nameCol = -1, qtyCol = -1, barcodeCol = -1, unitCol = -1;
    const labels: string[] = [];

    for (let colIdx = 0; colIdx < row.length; colIdx++) {
      const rawCell = (row[colIdx] || '').trim();
      const kind = classifyHeaderCell(normalizeHeaderText(rawCell));
      if (kind === 'code' && codeCol === -1) { codeCol = colIdx; labels.push(rawCell || 'Stok Kodu'); }
      else if (kind === 'name' && nameCol === -1) { nameCol = colIdx; labels.push(rawCell || 'Ürün Adı'); }
      else if (kind === 'qty' && qtyCol === -1) { qtyCol = colIdx; labels.push(rawCell || 'Ana Depo'); }
      else if (kind === 'barcode' && barcodeCol === -1) barcodeCol = colIdx;
      else if (kind === 'unit' && unitCol === -1) unitCol = colIdx;
    }

    if ([codeCol, nameCol, qtyCol].filter(idx => idx !== -1).length >= 2) {
      return { headerRowIndex: rowIdx, codeCol, nameCol, qtyCol, barcodeCol, unitCol, detectedLabels: labels };
    }
  }
  return null;
}

export function isMetadataOrBannerRow(cells: string[]): boolean {
  const nonEmpty = cells.map(c => c.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return true;
  if (normalizeHeaderText(nonEmpty.join(' ')).includes('port pilates')) return true;
  return nonEmpty.length === 1 && parseStockQuantity(nonEmpty[0]) === null;
}

function formatCellValue(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'number') return Number.isFinite(cell) ? String(cell) : '';
  return String(cell).replace(/[\r\n\t]+/g, ' ').trim();
}

export function parseXlsxBufferToText(buffer: ArrayBuffer): ParsedXlsxResult {
  const workbook = XLSX.read(buffer, { type: 'array' });
  if (!workbook.SheetNames.length) return { text: '', sheetName: '', rowCount: 0 };

  let bestSheetName = workbook.SheetNames[0];
  let bestRows: string[][] = [];

  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true });
    const rows = rawMatrix
      .map(row => (Array.isArray(row) ? row.map(formatCellValue) : []))
      .filter(row => row.some(cell => cell.length > 0));
    if (rows.length === 0) continue;

    if (detectHeaderColumns(rows)) { bestSheetName = name; bestRows = rows; break; }
    if (bestRows.length === 0) { bestSheetName = name; bestRows = rows; }
  }

  return { text: bestRows.map(row => row.join('\t')).join('\n'), sheetName: bestSheetName, rowCount: bestRows.length };
}
