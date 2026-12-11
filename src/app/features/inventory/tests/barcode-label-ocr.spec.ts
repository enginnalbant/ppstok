import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StokKarti } from '../../../models';
import {
  extractProductCodeCandidates,
  extractProductNameFromLabel,
  resolveLabelReading
} from '../engines/barcode-label-ocr.utils';

const CATALOG: StokKarti[] = [
  { id: '1', productCode: 'PP001298', productName: '5MM SAC', unit: 'Adet', safetyStock: 10, initialQty: 25, barcode: '8690001234567' },
  { id: '2', productCode: 'PP-002', productName: 'Alüminyum Makara', unit: 'Adet', safetyStock: 5, initialQty: 8, barcode: '8690007654321', sku: 'ALU-MK-02' },
  { id: '3', productCode: 'PP-ARCH', productName: 'Arşivli Parça', unit: 'Adet', safetyStock: 1, initialQty: 0, barcode: '8699999999999', archived: true }
];

describe('Dual-Zone Label Matcher (Product Code Priority + Barcode Fallback)', () => {
  it('extracts labeled product codes, alphanumeric tokens, and numeric barcodes from multi-line OCR text', () => {
    const raw = 'PORT PILATES\nÜrün Kodu: PP001298\n5MM SAC\n8690001234567';
    const extracted = extractProductCodeCandidates(raw);

    assert.equal(extracted.codes[0], 'PP001298');
    assert.deepEqual(extracted.barcodes, ['8690001234567']);
    assert.equal(extractProductNameFromLabel(raw, 'PP001298', '8690001234567'), 'PORT PILATES');
  });

  it('prioritizes productCode over barcode even when both are read and barcode points elsewhere', () => {
    const res = resolveLabelReading({
      productCodeText: 'Ürün Kodu: PP001298',
      barcodeValue: '8690007654321'
    }, CATALOG);

    assert.equal(res.matched, true);
    assert.equal(res.matchedBy, 'product_code');
    assert.equal(res.part?.productCode, 'PP001298');
    assert.equal(res.detectedBarcode, '8690007654321');
  });

  it('recovers unambiguous OCR character confusions (O/0, I/1) on product codes', () => {
    const res = resolveLabelReading({
      productCodeText: 'PPO01298',
      ocrText: 'PPO01298\n5MM SAC'
    }, CATALOG);

    assert.equal(res.matched, true);
    assert.equal(res.matchedBy, 'product_code_fuzzy');
    assert.equal(res.part?.productCode, 'PP001298');
  });

  it('falls back to barcode matching when product code is absent or unmatched', () => {
    const res = resolveLabelReading({
      productCodeText: '',
      barcodeValue: '8690007654321'
    }, CATALOG);

    assert.equal(res.matched, true);
    assert.equal(res.matchedBy, 'barcode');
    assert.equal(res.part?.productCode, 'PP-002');
  });

  it('returns an unmatched draft with detected code, name, barcode, and Turkish confirmation prompt', () => {
    const res = resolveLabelReading({
      productCodeText: 'Stok Kodu: PP-YOK-777',
      ocrText: 'Stok Kodu: PP-YOK-777\nÜrün Adı: Yeni Pilates Yayı\n8691112223334',
      barcodeValue: '8691112223334'
    }, CATALOG);

    assert.equal(res.matched, false);
    assert.equal(res.part, null);
    assert.equal(res.matchedBy, 'none');
    assert.equal(res.detectedProductCode, 'PP-YOK-777');
    assert.equal(res.detectedBarcode, '8691112223334');
    assert.equal(res.detectedName, 'Yeni Pilates Yayı');
    assert.ok(res.summary.includes('stok listenizde bulunamadı'));
  });
});
