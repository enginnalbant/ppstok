import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateNumericImportField,
  previewStockCsvImport,
  resolveReviewedStockImport
} from '../csv-import-review.utils';
import { processBulkImportData } from '../../import-export/bulk-import.utils';
import {
  parseStockQuantity,
  parseStockQuantityDetailed
} from '../../import-export/stock-wizard-xlsx.utils';

describe('C1 Two-Stage CSV/Excel Numeric Import Review Policy', () => {
  it('routes ambiguous TR/EN numbers to review_required instead of silent conversion in auto mode', () => {
    const dotAmb = evaluateNumericImportField('initialQty', '1.234', 'auto');
    assert.equal(dotAmb.status, 'review_required');
    assert.equal(dotAmb.value, null);
    assert.equal(dotAmb.issue?.suggestedTr, 1234);
    assert.equal(dotAmb.issue?.suggestedEn, 1.234);

    const commaAmb = evaluateNumericImportField('initialQty', '1,234', 'auto');
    assert.equal(commaAmb.status, 'review_required');
    assert.equal(commaAmb.issue?.suggestedTr, 1.234);
    assert.equal(commaAmb.issue?.suggestedEn, 1234);

    const invalid = evaluateNumericImportField('initialQty', '12abc', 'auto');
    assert.equal(invalid.status, 'rejected');

    const negative = evaluateNumericImportField('initialQty', '-5', 'auto', { allowNegative: false });
    assert.equal(negative.status, 'rejected');
    assert.equal(negative.issue?.reason, 'NEGATIVE_NOT_ALLOWED');

    assert.equal(evaluateNumericImportField('initialQty', '1.250,50', 'auto').value, 1250.5);
    assert.equal(evaluateNumericImportField('initialQty', '1,250.50', 'auto').value, 1250.5);
  });

  it('separates ready, review_required, and rejected rows in 2-stage stock CSV preview and requires explicit resolution', () => {
    const headers = ['productCode', 'productName', 'unit', 'safetyStock', 'initialQty', 'notes'];
    const rows = [
      ['STK-1', 'Somun M8', 'Adet', '10', '1.250,50', 'TR açık'],
      ['STK-2', 'Civata M8', 'Adet', '5', '1.234', 'Belirsiz ayırıcı'],
      ['STK-3', 'Rondela M8', 'Adet', '5', '1,234', 'Belirsiz virgül'],
      ['STK-4', 'Pul M8', 'Adet', 'abc', '20', 'Geçersiz sayı']
    ];

    const preview = previewStockCsvImport(headers, rows, 'auto');
    assert.equal(preview.canCommitDirectly, false);
    assert.equal(preview.readyRows.length, 1);
    assert.equal(preview.reviewRows.length, 2);
    assert.equal(preview.rejectedRows.length, 1);
    assert.equal(preview.readyRows[0].data?.initialQty, 1250.5);

    const partialResolution = resolveReviewedStockImport(preview, { 3: 'accept_tr' });
    assert.equal(partialResolution.approved.length, 2);
    assert.equal(partialResolution.approved[1].initialQty, 1234);
    assert.deepEqual(partialResolution.unresolvedRowNumbers, [4]);
    assert.deepEqual(partialResolution.rejectedRowNumbers, [5]);

    const fullResolution = resolveReviewedStockImport(preview, { 3: 'accept_tr', 4: 'accept_en' });
    assert.equal(fullResolution.unresolvedRowNumbers.length, 0);
    assert.equal(fullResolution.approved.length, 3);
    assert.equal(fullResolution.approved[2].initialQty, 1234);
  });

  it('blocks silent coercion in processBulkImportData and allows commit under explicit TR/EN policy', () => {
    const csvWithAmbiguous = [
      'productCode;productName;unit;safetyStock;initialQty;notes',
      'STK-10;Boru 40mm;Metre;10;1.234;Test'
    ].join('\n');

    const autoRes = processBulkImportData(csvWithAmbiguous, 'stok', [], [], 'auto');
    assert.equal(autoRes.feedback.success, false);
    assert.equal(autoRes.stocks, undefined);
    assert.equal(autoRes.feedback.reviewRequiredCount, 1);
    assert.equal(autoRes.stockPreview?.reviewRows.length, 1);

    const trRes = processBulkImportData(csvWithAmbiguous, 'stok', [], [], 'tr');
    assert.equal(trRes.feedback.success, true);
    assert.equal(trRes.stocks?.[0].initialQty, 1234);

    const enRes = processBulkImportData(csvWithAmbiguous, 'stok', [], [], 'en');
    assert.equal(enRes.feedback.success, true);
    assert.equal(enRes.stocks?.[0].initialQty, 1.234);

    assert.equal(parseStockQuantityDetailed('1.234', 'auto').status, 'ambiguous');
    assert.equal(parseStockQuantity('1.234', 'tr'), 1234);
    assert.equal(parseStockQuantity('1.234', 'en'), 1.234);
  });
});
