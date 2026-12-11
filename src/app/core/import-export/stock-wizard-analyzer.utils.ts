import type { StokKarti } from '../../models';
import { wasmNormalizeTurkish } from '../wasm/wasm-text';
import {
  detectHeaderColumns,
  isMetadataOrBannerRow,
  parseStockQuantity,
  type WizardColumnMap
} from './stock-wizard-xlsx.utils';

export type StockWizardMatchSource = 'code_and_name' | 'code' | 'name' | 'barcode' | 'new';

export interface StockWizardParsedItem {
  id: string;
  productCode: string;
  productName: string;
  barcode: string;
  unit: string;
  currentQty: number;
  newQty: number;
  delta: number;
  found: boolean;
  card: StokKarti | null;
  shouldUpdateCode: boolean;
  newProductCode: string;
  matchSource?: StockWizardMatchSource;
  isNewRecord?: boolean;
  selectedToAdd?: boolean;
}

export function normalizeTurkishString(str: string): string {
  if (!str) return '';
  return wasmNormalizeTurkish(str) ?? str.trim().replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase().replace(/\s+/g, ' ');
}

export function detectBestDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 15);
  for (const sep of ['\t', ';', ',']) {
    if (sample.some(line => line.includes(sep))) return sep;
  }
  return ';';
}

const normCode = (code: string) => (code || '').trim().toLowerCase();

function matchByCodeAndName(codeValue: string, nameValue: string, barcodeValue: string, stockCards: StokKarti[]) {
  const codeKey = normCode(codeValue);
  const nameKey = normalizeTurkishString(nameValue);
  const barcodeKey = (barcodeValue || '').trim();

  if (codeKey && nameKey) {
    const exact = stockCards.find(s => normCode(s.productCode) === codeKey && normalizeTurkishString(s.productName) === nameKey);
    if (exact) return { matchedCard: exact, shouldUpdateCode: false, newProductCode: '', matchSource: 'code_and_name' as StockWizardMatchSource };
  }
  if (codeKey) {
    const byCode = stockCards.find(s => normCode(s.productCode) === codeKey || (s.barcode && normCode(s.barcode) === codeKey));
    if (byCode) {
      const matchSource: StockWizardMatchSource = normCode(byCode.productCode) === codeKey ? 'code' : 'barcode';
      return { matchedCard: byCode, shouldUpdateCode: false, newProductCode: '', matchSource };
    }
  }
  if (barcodeKey) {
    const byBarcode = stockCards.find(s => s.barcode?.trim() === barcodeKey);
    if (byBarcode) return { matchedCard: byBarcode, shouldUpdateCode: false, newProductCode: '', matchSource: 'barcode' as StockWizardMatchSource };
  }
  if (nameKey) {
    const byName = stockCards.find(s => normalizeTurkishString(s.productName) === nameKey);
    if (byName) {
      const shouldUpdateCode = Boolean(codeKey && normCode(byName.productCode) !== codeKey);
      return { matchedCard: byName, shouldUpdateCode, newProductCode: shouldUpdateCode ? codeValue.trim() : '', matchSource: 'name' as StockWizardMatchSource };
    }
  }
  return { matchedCard: null as StokKarti | null, shouldUpdateCode: false, newProductCode: '', matchSource: 'new' as StockWizardMatchSource };
}

function extractRowFields(segments: string[], colMap: WizardColumnMap | null) {
  if (colMap) {
    const at = (idx: number) => (idx >= 0 ? (segments[idx] || '').trim() : '');
    return { codeValue: at(colMap.codeCol), nameValue: at(colMap.nameCol), qtyRaw: at(colMap.qtyCol), barcodeValue: at(colMap.barcodeCol), unitValue: at(colMap.unitCol) };
  }
  if (segments.length >= 4) return { codeValue: segments[1] || '', nameValue: segments[2] || '', qtyRaw: segments[3] || '', barcodeValue: '', unitValue: '' };
  if (segments.length === 3) return { codeValue: segments[0] || '', nameValue: segments[1] || '', qtyRaw: segments[2] || '', barcodeValue: '', unitValue: '' };
  return { codeValue: segments[0] || '', nameValue: '', qtyRaw: segments[1] || '', barcodeValue: '', unitValue: '' };
}

function matchFallbackSegments(segments: string[], stockCards: StokKarti[]) {
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg) continue;
    const found = stockCards.find(s => normCode(s.productCode) === normCode(seg) || s.barcode?.trim() === seg || s.id === seg);
    if (found) {
      let qtyCandidate: number | null = null;
      for (let j = 0; j < segments.length; j++) {
        if (i !== j) qtyCandidate = parseStockQuantity(segments[j]) ?? qtyCandidate;
      }
      return { matchedCard: found, qtyCandidate };
    }
  }
  return { matchedCard: null, qtyCandidate: null };
}

export function analyzeStockWizardText(rawInput: string, stockCards: StokKarti[]): StockWizardParsedItem[] {
  const nonEmptyLines = rawInput.trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (nonEmptyLines.length === 0) return [];

  const sep = detectBestDelimiter(nonEmptyLines);
  const rows = nonEmptyLines.map(line => line.split(sep).map(s => s.trim()));
  const colMap = detectHeaderColumns(rows);
  const parsed: StockWizardParsedItem[] = [];

  for (let rowIdx = colMap ? colMap.headerRowIndex + 1 : 0; rowIdx < rows.length; rowIdx++) {
    const segments = rows[rowIdx];
    if (segments.length < 2 || isMetadataOrBannerRow(segments)) continue;
    const { codeValue, nameValue, qtyRaw, barcodeValue, unitValue } = extractRowFields(segments, colMap);
    if (!codeValue && !nameValue) continue;

    let match = matchByCodeAndName(codeValue, nameValue, barcodeValue, stockCards);
    let qtyCandidate = parseStockQuantity(qtyRaw);
    if (!match.matchedCard && !colMap) {
      const fb = matchFallbackSegments(segments, stockCards);
      if (fb.matchedCard) {
        match = { matchedCard: fb.matchedCard, shouldUpdateCode: false, newProductCode: '', matchSource: 'code' };
        qtyCandidate = fb.qtyCandidate;
      }
    }

    if (match.matchedCard) {
      const currentQty = match.matchedCard.initialQty || 0;
      const newQty = qtyCandidate ?? currentQty;
      parsed.push({
        id: match.matchedCard.id, productCode: match.matchedCard.productCode, productName: match.matchedCard.productName,
        barcode: match.matchedCard.barcode || '-', unit: match.matchedCard.unit || unitValue || 'Adet',
        currentQty, newQty, delta: newQty - currentQty, found: true, card: match.matchedCard,
        shouldUpdateCode: match.shouldUpdateCode, newProductCode: match.newProductCode, matchSource: match.matchSource, isNewRecord: false
      });
    } else {
      const newQty = qtyCandidate ?? 0;
      const cleanCode = codeValue.trim();
      const cleanName = nameValue.trim();
      parsed.push({
        id: '', productCode: cleanCode || 'KODSUZ', productName: cleanName || cleanCode || 'Yeni Ürün',
        barcode: barcodeValue || '-', unit: unitValue || 'Adet', currentQty: 0, newQty, delta: newQty,
        found: false, card: null, shouldUpdateCode: false, newProductCode: '', matchSource: 'new', isNewRecord: Boolean(cleanCode || cleanName)
      });
    }
  }
  return parsed;
}
