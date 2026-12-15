import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { RecognitionEvent, StokKarti } from '../../../models';
import { buildIdentifierRegistry } from '../identity/identifier-registry.utils';
import { buildAisrpIndexFabric } from '../indexing/multi-layer-index.utils';
import { resolveStockIdentity } from '../identity/stock-resolver.utils';
import { understandProductLabel } from '../recognition/label-understanding.utils';
import { detectPortPilatesLabelTemplate } from '../recognition/label-template-profiles';
import { UnifiedBarcodeDecoderAdapter } from '../recognition/decoder-adapter.utils';
import { validateBarcodeCheckDigit } from '../identity/normalizer.utils';

function product(id: string, code: string, name: string, barcode?: string): StokKarti {
  return { id, productCode: code, productName: name, barcode, unit: 'Adet', safetyStock: 0, initialQty: 0 };
}

function resolve(
  products: StokKarti[], rawValue: string, source: RecognitionEvent['source'],
  options: { format?: RecognitionEvent['format']; label?: RecognitionEvent['label']; aliases?: { productId: string; value: string; scheme: 'ALIAS'; source: 'camera'; verificationStatus: 'pending' }[] } = {}
) {
  const registry = buildIdentifierRegistry(products, { tenantId: 'test', aliases: options.aliases });
  const fabric = buildAisrpIndexFabric(products, registry.records, 'test');
  const event: RecognitionEvent = {
    eventId: 'camera-test', sessionId: 'session-test', sequence: 1, source, rawValue,
    format: options.format, label: options.label, timestamp: Date.now()
  };
  return resolveStockIdentity(event, { tenantId: 'test', fabric });
}

const screw = product('p-1', 'PP001234', 'Bombe Başlı Vida M8x30 Galvanizli', 'PP-BAR-001');

describe('AISRP deterministic camera identity guard', () => {
  it('resolves a barcode only when it exactly exists in the live identifier index', () => {
    const result = resolve([screw], 'PP-BAR-001', 'barcode', { format: 'CODE_128' });
    assert.equal(result.status, 'exact_match');
    assert.equal(result.matchedProductId, 'p-1');
    assert.equal(result.aiUsed, false);
  });

  it('never selects a semantically similar stock for an unknown camera barcode', () => {
    const result = resolve([screw], 'PP-BAR-009', 'barcode', { format: 'CODE_128' });
    assert.equal(result.status, 'unmatched');
    assert.equal(result.matchedProductId, undefined);
    assert.equal(result.aiUsed, false);
    assert.equal(result.competingCandidates.length, 0);
  });

  it('resolves a complete exact stock name through the catalog name index', () => {
    const label = understandProductLabel(screw.productName);
    const result = resolve([screw], screw.productName, 'label', { label });
    assert.equal(result.status, 'exact_match');
    assert.equal(result.matchedProductId, 'p-1');
  });

  it('does not guess when two stock cards share the same exact name', () => {
    const duplicate = product('p-2', 'PP009999', screw.productName);
    const result = resolve([screw, duplicate], screw.productName, 'label', { label: understandProductLabel(screw.productName) });
    assert.equal(result.status, 'ambiguous_match');
    assert.equal(result.matchedProductId, undefined);
    assert.equal(result.competingCandidates.length, 2);
  });

  it('blocks a label whose observed stock code and name point to different products', () => {
    const other = product('p-2', 'PP009999', 'Altıköşe Civata M8x30');
    const label = { ...understandProductLabel(screw.productName), stockCode: screw.productCode, productName: other.productName };
    const result = resolve([screw, other], screw.productCode, 'label', { label });
    assert.equal(result.status, 'ambiguous_match');
    assert.equal(result.matchedProductId, undefined);
    assert.equal(result.competingCandidates.length, 2);
  });

  it('requires human confirmation for an unverified learned camera alias', () => {
    const result = resolve([screw], 'OLD-PP-CODE', 'barcode', {
      format: 'CODE_128',
      aliases: [{ productId: 'p-1', value: 'OLD-PP-CODE', scheme: 'ALIAS', source: 'camera', verificationStatus: 'pending' }]
    });
    assert.equal(result.status, 'ambiguous_match');
    assert.equal(result.matchedProductId, undefined);
  });
  it('rejects frames containing multiple different barcodes instead of taking the first', async () => {
    const decoder = new UnifiedBarcodeDecoderAdapter({
      nativeDetectorFactory: () => ({
        detect: async () => [
          { rawValue: 'PP-BAR-001', format: 'code_128' },
          { rawValue: 'PP-BAR-009', format: 'code_128' }
        ]
      })
    });
    assert.equal(await decoder.decode({}), null);
    decoder.dispose();
  });

  it('rejects an invalid EAN check digit before stock resolution', async () => {
    const decoder = new UnifiedBarcodeDecoderAdapter({
      nativeDetectorFactory: () => ({
        detect: async () => [{ rawValue: '4006381333932', format: 'ean_13' }]
      })
    });
    assert.equal(await decoder.decode({}), null);
    decoder.dispose();
  });

  it('rejects collisions where one stock barcode equals another stock code', () => {
    const collision = product('p-2', 'PP-BAR-001', 'Different Product');
    const result = resolve([screw, collision], 'PP-BAR-001', 'barcode', { format: 'CODE_128' });
    assert.equal(result.status, 'ambiguous_match');
    assert.equal(result.matchedProductId, undefined);
    assert.equal(result.competingCandidates.length, 2);
  });

  it('keeps OCR similarity ranking in confirmation-only state', () => {
    const text = 'Bombe Basli Vida M8x30 Galv';
    const result = resolve([screw], text, 'ocr', { label: understandProductLabel(text) });
    assert.notEqual(result.status, 'probable_match');
    assert.equal(result.matchedProductId, undefined);
  });

  it('does not apply EAN/UPC check digits to numeric Code 128 stock barcodes', () => {
    const result = validateBarcodeCheckDigit('123456789011', 'CODE_128');
    assert.equal(result.valid, true);
    assert.equal(result.checked, false);
  });

  it('still rejects an invalid EAN check digit', () => {
    const result = validateBarcodeCheckDigit('4006381333932', 'EAN_13');
    assert.equal(result.valid, false);
    assert.equal(result.checked, true);
  });

  it('uses the exact stock code to disambiguate a duplicated product name', () => {
    const duplicate = product('p-2', 'PP009999', screw.productName);
    const label = understandProductLabel(['PRODUCT NO: ' + screw.productCode, 'MODEL: ' + screw.productName].join('\\n'));
    const result = resolve([screw, duplicate], screw.productCode, 'label', { label });
    assert.equal(result.status, 'exact_match');
    assert.equal(result.matchedProductId, 'p-1');
  });

  it('extracts the printed barcode value from the label field', () => {
    const label = understandProductLabel([
      'PRODUCT NO: ' + screw.productCode,
      'MODEL: ' + screw.productName,
      'BARCODE (BARKOD): PP-BAR-001'
    ].join('\\n'));
    assert.equal(label.barcodeValue, 'PP-BAR-001');
    const result = resolve([screw], screw.productCode, 'label', { label });
    assert.equal(result.status, 'exact_match');
    assert.equal(result.matchedProductId, 'p-1');
  });

  it('preserves an explicit MODEL field before applying semantic name heuristics', () => {
    const name = 'Bombe Başlı Vida M8x30 Galvanizli';
    const label = understandProductLabel(['PRODUCT NO: PP001234', 'MODEL: ' + name].join('\\n'));
    assert.equal(label.productName, name);
  });

});