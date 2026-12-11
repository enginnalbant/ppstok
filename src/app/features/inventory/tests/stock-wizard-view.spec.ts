import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as XLSX from 'xlsx';
import type { StokKarti } from '../../../models';
import { analyzeStockWizardText } from '../../../core/import-export/stock-wizard-analyzer.utils';
import {
  isSpreadsheetFileName,
  parseStockQuantity,
  parseXlsxBufferToText
} from '../../../core/import-export/stock-wizard-xlsx.utils';
import {
  analyzeWizardInputDiagnostics,
  buildSampleWizardCsv,
  filterParsedWizardItems
} from '../engines/stock-wizard-view.utils';
import { buildStockWizardSavePlan } from '../logic/stock-wizard-ops.utils';

const MOCK_PARTS: StokKarti[] = [
  { id: '1', productCode: 'PP-001', productName: '5mm Çelik Sac', unit: 'Adet', safetyStock: 10, initialQty: 15, barcode: '8690001' },
  { id: '2', productCode: 'PP-002', productName: 'Alüminyum Makara', unit: 'Adet', safetyStock: 5, initialQty: 8 }
];

function createXlsxArrayBuffer(rows: (string | number)[][], sheetName = 'Stoklar'): ArrayBuffer {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  return out instanceof Uint8Array
    ? out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength)
    : out;
}

describe('Bulk Stock Update Wizard Helpers', () => {
  it('computes real-time CSV format, columns, data rows, and match preview', () => {
    const empty = analyzeWizardInputDiagnostics('', MOCK_PARTS);
    assert.equal(empty.isValidStructure, false);
    assert.equal(empty.formatLabel, 'Bekleniyor');

    const csv = 'ID;Stok Kodu;Ürün Adı;Ana Depo;Düzenle\n101;PP-001;5mm Çelik Sac;25;Evet\n102;UNKNOWN;Yok Ürün;4;Evet';
    const diag = analyzeWizardInputDiagnostics(csv, MOCK_PARTS, 'sku');
    assert.equal(diag.formatLabel, 'CSV (;)');
    assert.equal(diag.columnCount, 5);
    assert.equal(diag.dataRowCount, 2);
    assert.equal(diag.isValidStructure, true);
    assert.equal(diag.matchedCount, 1);
    assert.equal(diag.unmatchedCount, 1);
    assert.equal(diag.newRecordCount, 1);
  });

  it('builds dynamic sample CSV from real catalog cards and filters parsed rows', () => {
    const sample = buildSampleWizardCsv(MOCK_PARTS);
    assert.ok(sample.includes('PP-001'));
    assert.ok(sample.includes('Alüminyum Makara'));

    const filtered = filterParsedWizardItems([
      { id: '1', productCode: 'PP-001', productName: '5mm Çelik Sac', barcode: '8690001', unit: 'Adet', currentQty: 15, newQty: 25, delta: 10, found: true, card: MOCK_PARTS[0], shouldUpdateCode: false, newProductCode: '' },
      { id: '2', productCode: 'PP-002', productName: 'Alüminyum Makara', barcode: '-', unit: 'Adet', currentQty: 8, newQty: 12, delta: 4, found: true, card: MOCK_PARTS[1], shouldUpdateCode: false, newProductCode: '' }
    ], 'makara');
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].productCode, 'PP-002');
  });

  it('parses Turkish and Excel stock quantities and recognizes spreadsheet extensions', () => {
    assert.equal(isSpreadsheetFileName('port-pilates-stok.xlsx'), true);
    assert.equal(isSpreadsheetFileName('export.XLS'), true);
    assert.equal(isSpreadsheetFileName('stok.csv'), false);

    assert.equal(parseStockQuantity(42), 42);
    assert.equal(parseStockQuantity('1.250'), 1250);
    assert.equal(parseStockQuantity('12,5'), 12.5);
    assert.equal(parseStockQuantity('1.250,75'), 1250.75);
    assert.equal(parseStockQuantity('18 Adet'), 18);
    assert.equal(parseStockQuantity('Düzenle'), null);
  });

  it('reads Port Pilates Portal XLSX workbooks, matches code+name, reads Ana Depo qty, and flags missing items as new', () => {
    const buffer = createXlsxArrayBuffer([
      ['Port Pilates - Portal', '', '', '', ''],
      ['ID', 'Stok Kodu', 'Ürün Adı', 'Ana Depo', 'Düzenle'],
      [1, 'PP-001', '5mm Çelik Sac', 25, 'Düzenle'],
      [2, 'PP-002-REV', 'Alüminyum Makara', '1.250', 'Düzenle'],
      [3, 'PP-999', 'Yeni Reformer Yayı', '12,5', 'Düzenle']
    ]);

    const parsedBook = parseXlsxBufferToText(buffer);
    assert.equal(parsedBook.sheetName, 'Stoklar');
    assert.equal(parsedBook.rowCount, 5);

    const diag = analyzeWizardInputDiagnostics(parsedBook.text, MOCK_PARTS, 'sku', 'xlsx');
    assert.equal(diag.formatLabel, 'Excel (XLSX)');
    assert.equal(diag.isValidStructure, true);
    assert.equal(diag.dataRowCount, 3);
    assert.equal(diag.matchedCount, 2);
    assert.equal(diag.newRecordCount, 1);
    assert.deepEqual(diag.detectedHeaders, ['Stok Kodu', 'Ürün Adı', 'Ana Depo']);

    const items = analyzeStockWizardText(parsedBook.text, MOCK_PARTS);
    assert.equal(items.length, 3);

    const exact = items[0];
    assert.equal(exact.found, true);
    assert.equal(exact.matchSource, 'code_and_name');
    assert.equal(exact.productCode, 'PP-001');
    assert.equal(exact.newQty, 25);
    assert.equal(exact.delta, 10);

    const byName = items[1];
    assert.equal(byName.found, true);
    assert.equal(byName.matchSource, 'name');
    assert.equal(byName.card?.id, '2');
    assert.equal(byName.shouldUpdateCode, true);
    assert.equal(byName.newProductCode, 'PP-002-REV');
    assert.equal(byName.newQty, 1250);

    const missing = items[2];
    assert.equal(missing.found, false);
    assert.equal(missing.isNewRecord, true);
    assert.equal(missing.matchSource, 'new');
    assert.equal(missing.productCode, 'PP-999');
    assert.equal(missing.productName, 'Yeni Reformer Yayı');
    assert.equal(missing.newQty, 12.5);
  });

  it('builds save plans that both update existing cards and create new cards when createMissing is enabled', () => {
    const buffer = createXlsxArrayBuffer([
      ['Port Pilates - Portal', '', '', '', ''],
      ['ID', 'Stok Kodu', 'Ürün Adı', 'Ana Depo', 'Düzenle'],
      [1, 'PP-001', '5mm Çelik Sac', 20, 'Düzenle'],
      [2, 'PP-NEW-1', 'Cadillac Barı', 14, 'Düzenle']
    ]);
    const items = analyzeStockWizardText(parseXlsxBufferToText(buffer).text, MOCK_PARTS);

    const planWithNew = buildStockWizardSavePlan(items, '2026-12-10', 'Engin', 'XLSX aktarım', 19, { createMissing: true });
    assert.equal(planWithNew.updatedCount, 1);
    assert.equal(planWithNew.createdCount, 1);
    assert.equal(planWithNew.steps.length, 2);
    const createdStep = planWithNew.steps.find(s => s.isNew);
    assert.ok(createdStep);
    assert.equal(createdStep.updatedCard.productCode, 'PP-NEW-1');
    assert.equal(createdStep.updatedCard.productName, 'Cadillac Barı');
    assert.equal(createdStep.updatedCard.initialQty, 14);
    assert.equal(createdStep.movement?.location, 'Ana Depo');
    assert.equal(createdStep.movement?.quantity, 14);

    const planUpdateOnly = buildStockWizardSavePlan(items, '2026-12-10', 'Engin', '', 5, { createMissing: false });
    assert.equal(planUpdateOnly.updatedCount, 1);
    assert.equal(planUpdateOnly.createdCount, 0);
    assert.equal(planUpdateOnly.steps.length, 1);
  });

  it('persists only user-selected missing stocks when selective approval is used', () => {
    const buffer = createXlsxArrayBuffer([
      ['Port Pilates - Portal', '', '', '', ''],
      ['ID', 'Stok Kodu', 'Ürün Adı', 'Ana Depo', 'Düzenle'],
      [1, 'PP-001', '5mm Çelik Sac', 25, 'Düzenle'],
      [2, 'PP-NEW-A', 'Yeni Yay A', 10, 'Düzenle'],
      [3, 'PP-NEW-B', 'Yeni Yay B', 20, 'Düzenle']
    ]);
    const items = analyzeStockWizardText(parseXlsxBufferToText(buffer).text, MOCK_PARTS).map(item => {
      if (item.productCode === 'PP-NEW-A') return { ...item, selectedToAdd: true };
      if (item.productCode === 'PP-NEW-B') return { ...item, selectedToAdd: false };
      return item;
    });

    const plan = buildStockWizardSavePlan(items, '2026-12-10', 'Engin', 'Seçimli onay', 20, { createMissing: true });
    assert.equal(plan.updatedCount, 1);
    assert.equal(plan.createdCount, 1);
    assert.deepEqual(plan.steps.map(s => s.updatedCard.productCode), ['PP-001', 'PP-NEW-A']);
  });
});
