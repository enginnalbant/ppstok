import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StokKarti } from '../../../models';
import { resolveScannedBarcode } from '../engines/barcode-engine.utils';
import { computeUniformCanvasSize } from '../engines/barcode-image-sizing.utils';
import {
  extractProductCodeCandidates,
  extractProductNameFromLabel,
  resolveLabelReading
} from '../engines/barcode-label-ocr.utils';
import { barcodesMatchNormalized } from '../engines/barcode-normalize.utils';
import { OCR_FALLBACK_NOTICE_TR, resolveLiveDecodedBarcode } from '../engines/wizard-live-scan.utils';

const CATALOG: StokKarti[] = [
  { id: '1', productCode: 'PP001298', productName: '5MM SAC', unit: 'Adet', safetyStock: 10, initialQty: 25, barcode: '8690001234567' },
  { id: '2', productCode: 'PP-002', productName: 'Alüminyum Makara', unit: 'Adet', safetyStock: 5, initialQty: 8, barcode: '8690007654321', sku: 'ALU-MK-02' },
  { id: '3', productCode: 'PP-ARCH', productName: 'Arşivli Parça', unit: 'Adet', safetyStock: 1, initialQty: 0, barcode: '8699999999999', archived: true },
  { id: '4', productCode: 'UPC-ITEM', productName: 'UPC-A 12 Hane Ürün', unit: 'Adet', safetyStock: 2, initialQty: 12, barcode: '012345678905' },
  { id: '5', productCode: 'EAN-ITEM', productName: 'EAN-13 0 Önekli Ürün', unit: 'Adet', safetyStock: 2, initialQty: 15, barcode: '0036000291452' },
  { id: '6', productCode: 'KLP-1001', productName: 'Kelepçe 1001', unit: 'Adet', safetyStock: 5, initialQty: 40, barcode: 'CODE128-AB09' },
  { id: '7', productCode: 'ÖZ-120', productName: 'Özel Yay 120', unit: 'Adet', safetyStock: 3, initialQty: 9, barcode: 'OZ120-B' }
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

  it('matches 12-digit UPC-A stored against 0-prefixed 13-digit EAN-13 scanned and vice versa', () => {
    const upcStoredEanScanned = resolveLabelReading({ barcodeValue: '0012345678905' }, CATALOG);
    assert.equal(upcStoredEanScanned.matched, true);
    assert.equal(upcStoredEanScanned.matchedBy, 'barcode');
    assert.equal(upcStoredEanScanned.part?.productCode, 'UPC-ITEM');

    const eanStoredUpcScanned = resolveLabelReading({ barcodeValue: '036000291452' }, CATALOG);
    assert.equal(eanStoredUpcScanned.matched, true);
    assert.equal(eanStoredUpcScanned.matchedBy, 'barcode');
    assert.equal(eanStoredUpcScanned.part?.productCode, 'EAN-ITEM');

    const engineHit = resolveScannedBarcode('0012345678905', CATALOG, [], []);
    assert.equal(engineHit.matched, true);
    assert.equal(engineHit.part?.productCode, 'UPC-ITEM');
  });

  it('preserves exact case-insensitive matching for alphanumeric barcodes and INV-PA-<code> without false positives', () => {
    const alphaHit = resolveLabelReading({ barcodeValue: 'code128-ab09' }, CATALOG);
    assert.equal(alphaHit.matched, true);
    assert.equal(alphaHit.matchedBy, 'barcode');
    assert.equal(alphaHit.part?.productCode, 'KLP-1001');

    const alphaNoFalsePos = resolveLabelReading({ barcodeValue: '0CODE128-AB09' }, CATALOG);
    assert.equal(alphaNoFalsePos.matched, false);
    assert.equal(barcodesMatchNormalized('00ABC', 'ABC'), false);

    const invShort = resolveLabelReading({ barcodeValue: 'INV-PA-PP001298' }, CATALOG);
    assert.equal(invShort.matched, true);
    assert.equal(invShort.matchedBy, 'product_code');
    assert.equal(invShort.part?.productCode, 'PP001298');
  });

  it('accepts a barcode-only match immediately without invoking OCR', async () => {
    let ocrCalls = 0;
    let matchedPartCode = '';
    const outcome = await resolveLiveDecodedBarcode('0012345678905', {
      hasDirectMatch: raw => resolveLabelReading({ productCodeText: raw, barcodeValue: raw }, CATALOG).matched,
      captureLabel: async () => { ocrCalls++; return null; },
      onLabelReading: reading => {
        const res = resolveLabelReading(reading, CATALOG);
        matchedPartCode = res.part?.productCode || '';
      },
      onBarcodeFallback: () => { assert.fail('fallback should not run on direct match'); }
    });

    assert.equal(outcome, 'direct');
    assert.equal(ocrCalls, 0);
    assert.equal(matchedPartCode, 'UPC-ITEM');
  });

  it('falls back to handleScannedCode and emits Turkish notice when OCR reader throws', async () => {
    const fallbackCodes: string[] = [];
    const notices: string[] = [];
    const outcome = await resolveLiveDecodedBarcode('8690007654321', {
      hasDirectMatch: () => false,
      captureLabel: async () => { throw new Error('CDN worker load failed'); },
      onLabelReading: () => { assert.fail('OCR label reading should not run when captureLabel throws'); },
      onBarcodeFallback: raw => { fallbackCodes.push(raw); },
      onOcrFallbackNotice: msg => { notices.push(msg); }
    });

    assert.equal(outcome, 'ocr_error_fallback');
    assert.deepEqual(fallbackCodes, ['8690007654321']);
    assert.deepEqual(notices, [OCR_FALLBACK_NOTICE_TR]);
    const resolved = resolveLabelReading({ productCodeText: fallbackCodes[0], barcodeValue: fallbackCodes[0] }, CATALOG);
    assert.equal(resolved.matched, true);
    assert.equal(resolved.part?.productCode, 'PP-002');
  });

  it('still resolves OCR noise (KLP-1OO1) and Turkish product codes (ÖZ-120)', () => {
    const noisy = resolveLabelReading({ productCodeText: 'KLP-1OO1' }, CATALOG);
    assert.equal(noisy.matched, true);
    assert.equal(noisy.matchedBy, 'product_code_fuzzy');
    assert.equal(noisy.part?.productCode, 'KLP-1001');

    const turkish = resolveLabelReading({ productCodeText: 'ÖZ-120' }, CATALOG);
    assert.equal(turkish.matched, true);
    assert.equal(turkish.matchedBy, 'product_code');
    assert.equal(turkish.part?.productCode, 'ÖZ-120');
  });

  it('preserves aspect ratio in computeUniformCanvasSize for wide, tall, and upscaled crops', () => {
    const wide = computeUniformCanvasSize(2000, 1000, 1600, 1200, 600);
    assert.equal(wide.width, 1600);
    assert.equal(wide.height, 800);
    assert.ok(Math.abs(wide.width / wide.height - 2) < 0.01);

    const tall = computeUniformCanvasSize(400, 900, 1600, 1200, 600);
    assert.equal(tall.height, 1200);
    assert.ok(Math.abs(tall.width / tall.height - 400 / 900) < 0.01);

    const small = computeUniformCanvasSize(500, 300, 1600, 1200, 600);
    assert.equal(small.width, 1000);
    assert.equal(small.height, 600);
  });
});
