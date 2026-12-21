import { parseLocalizedNumber, type NumberLocalePolicy } from './currency.utils';

export type ImportCellStatus = 'ok' | 'empty' | 'review_required' | 'rejected';
export type ImportRowDecision = 'ready' | 'review_required' | 'rejected';
export type ImportReviewResolutionAction = 'accept_tr' | 'accept_en' | 'reject';

export interface ImportFieldIssue {
  field: string;
  rawValue: string;
  status: 'review_required' | 'rejected';
  reason: string;
  suggestedTr?: number | null;
  suggestedEn?: number | null;
}

export interface NumericFieldEvaluation {
  status: ImportCellStatus;
  value: number | null;
  issue?: ImportFieldIssue;
}

export interface CsvImportReviewRow<T> {
  rowNumber: number;
  decision: ImportRowDecision;
  data: T | null;
  issues: ImportFieldIssue[];
  rawCells: Record<string, string>;
}

export interface CsvImportPreviewResult<T> {
  policy: NumberLocalePolicy;
  totalRows: number;
  readyRows: CsvImportReviewRow<T>[];
  reviewRows: CsvImportReviewRow<T>[];
  rejectedRows: CsvImportReviewRow<T>[];
  canCommitDirectly: boolean;
}

export interface ReviewedStockCsvRow {
  productCode: string;
  productName: string;
  unit: string;
  safetyStock: number;
  initialQty: number;
  notes: string;
}

export function evaluateNumericImportField(
  field: string,
  rawValue: unknown,
  policy: NumberLocalePolicy = 'auto',
  options?: { required?: boolean; allowNegative?: boolean; defaultIfEmpty?: number }
): NumericFieldEvaluation {
  const rawStr = rawValue === null || rawValue === undefined ? '' : String(rawValue).trim();
  const parsed = parseLocalizedNumber(rawValue, policy);

  if (parsed.status === 'empty') {
    if (options?.required) {
      return { status: 'rejected', value: null, issue: { field, rawValue: rawStr, status: 'rejected', reason: 'REQUIRED_VALUE_MISSING' } };
    }
    return { status: 'empty', value: options?.defaultIfEmpty ?? 0 };
  }

  if (parsed.status === 'ambiguous') {
    const tr = parseLocalizedNumber(rawStr, 'tr');
    const en = parseLocalizedNumber(rawStr, 'en');
    return {
      status: 'review_required',
      value: null,
      issue: {
        field,
        rawValue: rawStr,
        status: 'review_required',
        reason: parsed.reason || 'AMBIGUOUS_SEPARATOR',
        suggestedTr: tr.status === 'ok' ? tr.value : null,
        suggestedEn: en.status === 'ok' ? en.value : null
      }
    };
  }

  if (parsed.status === 'invalid' || parsed.value === null) {
    return {
      status: 'rejected',
      value: null,
      issue: { field, rawValue: rawStr, status: 'rejected', reason: parsed.reason || 'INVALID_NUMBER' }
    };
  }

  if (!options?.allowNegative && parsed.value < 0) {
    return {
      status: 'rejected',
      value: null,
      issue: { field, rawValue: rawStr, status: 'rejected', reason: 'NEGATIVE_NOT_ALLOWED' }
    };
  }

  return { status: 'ok', value: parsed.value };
}

export function previewStockCsvImport(
  headers: string[],
  rows: string[][],
  policy: NumberLocalePolicy = 'auto'
): CsvImportPreviewResult<ReviewedStockCsvRow> {
  const lower = headers.map(h => h.toLowerCase());
  const nameIdx = lower.findIndex(
    h => h.includes('name') || h.includes('tanim') || h.includes('ürün_adi') || h.includes('urunadi') || h.includes('baslik')
  );
  if (nameIdx === -1) {
    throw new Error('CSV başlıklarında ürün adı/tanımı (name veya productName) bulunamadı.');
  }
  const codeIdx = lower.findIndex(h => h.includes('code') || h.includes('kod'));
  const unitIdx = lower.findIndex(h => h.includes('unit') || h.includes('birim'));
  const safetyIdx = lower.findIndex(h => h.includes('safety') || h.includes('emniyet'));
  const qtyIdx = lower.findIndex(h => h.includes('qty') || h.includes('miktar') || h.includes('acilis') || h.includes('initial'));
  const notesIdx = lower.findIndex(h => h.includes('note') || h.includes('aciklama') || h.includes('not'));

  const readyRows: CsvImportReviewRow<ReviewedStockCsvRow>[] = [];
  const reviewRows: CsvImportReviewRow<ReviewedStockCsvRow>[] = [];
  const rejectedRows: CsvImportReviewRow<ReviewedStockCsvRow>[] = [];

  rows.forEach((cols, idx) => {
    const rowNumber = idx + 2;
    const productName = (cols[nameIdx] || '').trim();
    const productCode = codeIdx !== -1 && cols[codeIdx] ? cols[codeIdx].trim() : `STK-ROW-${rowNumber}`;
    const unit = unitIdx !== -1 && cols[unitIdx] ? cols[unitIdx].trim() : 'Adet';
    const notes = notesIdx !== -1 ? (cols[notesIdx] || '').trim() : '';
    const safetyRaw = safetyIdx !== -1 ? cols[safetyIdx] : '';
    const qtyRaw = qtyIdx !== -1 ? cols[qtyIdx] : '';
    const rawCells: Record<string, string> = { productCode, productName, unit, safetyStock: safetyRaw || '', initialQty: qtyRaw || '', notes };

    const issues: ImportFieldIssue[] = [];
    if (!productName) {
      issues.push({ field: 'productName', rawValue: '', status: 'rejected', reason: 'REQUIRED_VALUE_MISSING' });
    }
    const safetyEval = evaluateNumericImportField('safetyStock', safetyRaw, policy, { defaultIfEmpty: 0 });
    const qtyEval = evaluateNumericImportField('initialQty', qtyRaw, policy, { defaultIfEmpty: 0 });
    if (safetyEval.issue) issues.push(safetyEval.issue);
    if (qtyEval.issue) issues.push(qtyEval.issue);

    if (issues.some(i => i.status === 'rejected')) {
      rejectedRows.push({ rowNumber, decision: 'rejected', data: null, issues, rawCells });
    } else if (issues.some(i => i.status === 'review_required')) {
      reviewRows.push({ rowNumber, decision: 'review_required', data: null, issues, rawCells });
    } else {
      readyRows.push({
        rowNumber,
        decision: 'ready',
        data: { productCode, productName, unit, safetyStock: safetyEval.value ?? 0, initialQty: qtyEval.value ?? 0, notes },
        issues: [],
        rawCells
      });
    }
  });

  return {
    policy,
    totalRows: rows.length,
    readyRows,
    reviewRows,
    rejectedRows,
    canCommitDirectly: reviewRows.length === 0 && rejectedRows.length === 0 && readyRows.length > 0
  };
}

export function resolveReviewedStockImport(
  preview: CsvImportPreviewResult<ReviewedStockCsvRow>,
  resolutions: Record<number, ImportReviewResolutionAction>
): { approved: ReviewedStockCsvRow[]; rejectedRowNumbers: number[]; unresolvedRowNumbers: number[] } {
  const approved: ReviewedStockCsvRow[] = preview.readyRows.map(r => r.data!).filter(Boolean);
  const rejectedRowNumbers: number[] = preview.rejectedRows.map(r => r.rowNumber);
  const unresolvedRowNumbers: number[] = [];

  for (const row of preview.reviewRows) {
    const action = resolutions[row.rowNumber];
    if (!action) {
      unresolvedRowNumbers.push(row.rowNumber);
      continue;
    }
    if (action === 'reject') {
      rejectedRowNumbers.push(row.rowNumber);
      continue;
    }
    const chosenPolicy: NumberLocalePolicy = action === 'accept_tr' ? 'tr' : 'en';
    const safetyEval = evaluateNumericImportField('safetyStock', row.rawCells['safetyStock'], chosenPolicy, { defaultIfEmpty: 0 });
    const qtyEval = evaluateNumericImportField('initialQty', row.rawCells['initialQty'], chosenPolicy, { defaultIfEmpty: 0 });
    if (safetyEval.issue || qtyEval.issue) {
      rejectedRowNumbers.push(row.rowNumber);
      continue;
    }
    approved.push({
      productCode: row.rawCells['productCode'],
      productName: row.rawCells['productName'],
      unit: row.rawCells['unit'] || 'Adet',
      safetyStock: safetyEval.value ?? 0,
      initialQty: qtyEval.value ?? 0,
      notes: row.rawCells['notes'] || ''
    });
  }

  return { approved, rejectedRowNumbers, unresolvedRowNumbers };
}
