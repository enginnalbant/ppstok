import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { StokKarti } from '../../../models';
import {
  BARCOPRO_LABEL_TEMPLATE,
  detectLabelRegionsFromFrame,
  isNonIdentifyingBarcode,
} from '../vision/barcopro-label-layout.utils';
import { FrameConsensusTracker } from '../capture/frame-consensus.utils';
import { matchVisualStockObservation } from '../recognition/visual-stock-matcher.utils';
import { extractAurolisStockCode } from '../recognition/visual-signal-parser.utils';
import { understandProductLabel } from '../recognition/label-understanding.utils';
import { buildIdentifierRegistry } from '../identity/identifier-registry.utils';
import { buildAisrpIndexFabric } from '../indexing/multi-layer-index.utils';
import { resolveStockIdentity } from '../identity/stock-resolver.utils';

const snap = JSON.parse(readFileSync('docs/aisrp/catalog/catalog-snapshot.json', 'utf8')) as {
  records: { row: number; code: string; name: string; value: number | null }[];
};
const catalogProducts: StokKarti[] = snap.records.map((r) => ({
  id: `stk-${r.row}`,
  productCode: r.code,
  productName: r.name,
  unit: 'Adet',
  initialQty: 0,
  safetyStock: 0,
}));

test('BarcoPro 150 DPI layout detector isolates Band 1 (Code), Band 2 (Name), Band 3 (Barcode)', () => {
  const w = 600, h = 200;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  // Draw exact BarcoPro 560x153 black border at x=20..580, y=20..173
  for (let x = 20; x <= 580; x++) {
    for (const y of [20, 21, 172, 173]) {
      const i = (y * w + x) * 4;
      rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
    }
  }
  for (let y = 20; y <= 173; y++) {
    for (const x of [20, 21, 579, 580]) {
      const i = (y * w + x) * 4;
      rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
    }
  }
  const regions = detectLabelRegionsFromFrame(rgba, w, h, BARCOPRO_LABEL_TEMPLATE);
  assert.equal(regions.detectedBorder, true);
  assert.ok(regions.stockCodeRect.y < regions.productNameRect.y);
  assert.ok(regions.productNameRect.y < regions.barcodeRect.y);
  assert.ok(regions.labelBounds.width >= 540 && regions.labelBounds.height >= 140);
});

test('Eliminates random stock pulls from misprinted BarcoPro "0" barcodes & 1-frame phantom decodes', () => {
  assert.equal(isNonIdentifyingBarcode('0'), true);
  assert.equal(isNonIdentifyingBarcode('12'), true);
  assert.equal(isNonIdentifyingBarcode('PP002540'), false);

  const consensus = new FrameConsensusTracker({ windowMs: 900, requiredHits: 2 });
  // BarcoPro misprinted "0" barcode rejected immediately
  assert.equal(consensus.observe({ rawValue: '0', symbology: 'CODE_128', checkDigitValid: true, timestampMs: 100 }).reason, 'rejected_non_identifying');
  // 1-frame phantom CODE_39 noise is NOT accepted until a 2nd consistent frame arrives
  assert.equal(consensus.observe({ rawValue: 'NOISE99', symbology: 'CODE_39', checkDigitValid: true, timestampMs: 200 }).accepted, false);
  assert.equal(consensus.observe({ rawValue: 'NOISE99', symbology: 'CODE_39', checkDigitValid: true, timestampMs: 350 }).accepted, true);
  // Valid Aurolis PP Code 128 confirms immediately
  assert.equal(consensus.observe({ rawValue: 'PP002540', symbology: 'CODE_128', checkDigitValid: true, timestampMs: 400 }).accepted, true);

  // Stock resolver NEVER fuzzy-falls back for failed/non-identifying barcodes
  const reg = buildIdentifierRegistry(catalogProducts.slice(0, 100));
  const fabric = buildAisrpIndexFabric(catalogProducts.slice(0, 100), reg.records, 'default');
  const zeroRes = resolveStockIdentity({ eventId: 'e-0', sessionId: 's', sequence: 1, source: 'barcode', rawValue: '0', timestamp: 1 }, { fabric });
  assert.equal(zeroRes.status, 'invalid_input');
  assert.equal(zeroRes.matchedProductId, undefined);
  const missRes = resolveStockIdentity({ eventId: 'e-1', sessionId: 's', sequence: 2, source: 'barcode', rawValue: 'PP999999999', timestamp: 2 }, { fabric });
  assert.equal(missRes.status, 'unmatched');
  assert.equal(missRes.matchedProductId, undefined);
});

test('Real BarcoPro Page 1 & 2 labels cross-validate with 100% accuracy against 2,439-product catalog', () => {
  const realLabels: [string, string][] = [
    ['PP002540', 'SELÜLOZİK TİNER'],
    ['PP008019', 'SENSON REFORMER LOGO'],
    ['PPOFS007', 'SEPARATÖR PLASTİK 1-31 RAKAM'],
    ['PPA211000000000', 'SHOULDER PAD'],
    ['PPM006', 'SIVI SABUN (5KG)'],
    ['PP337710', 'SİLİKON TEKER Ø50X20MM GÖBEK Ø6MM'],
    ['PP003701', 'SİYAH DERİ'],
    ['PPM016-02', 'ÇÖP POŞETİ ORTA BOY'],
    ['PP005205', 'D32 10MM - 100*100 SÜNGER'],
  ];
  for (const [code, name] of realLabels) {
    assert.equal(extractAurolisStockCode(code), code);
    const parsed = understandProductLabel(`${code}\n${name}`);
    assert.equal(parsed.stockCode, code);
    // Simulate misprinted BarcoPro barcode "0" alongside Band 1 code + Band 2 name
    const res = matchVisualStockObservation({ codeText: code, nameText: name, barcodeValue: '0', timestampMs: 1 }, catalogProducts);
    assert.equal(res.tier, 'high', `Failed on ${code}`);
    assert.equal(res.autoSelectAllowed, true);
    assert.equal(res.selected?.productCode, code);
    assert.ok(res.candidates[0].score >= 0.98);
  }
});

test('OCR confusion recovery, conflict flagging, variant safety, and 0% false positives on random noise', () => {
  // OCR O/0 confusion + matching product name cross-validates to high confidence
  const ocrRecovered = matchVisualStockObservation(
    { codeText: 'PPO0254O', nameText: 'SELÜLOZİK TİNER', barcodeValue: '0', timestampMs: 1 },
    catalogProducts
  );
  assert.equal(ocrRecovered.tier, 'high');
  assert.equal(ocrRecovered.selected?.productCode, 'PP002540');

  // Conflicting OCR-corrected guess vs product name MUST block auto-selection and flag conflict
  const conflict = matchVisualStockObservation(
    { codeText: 'PPO0254O', nameText: 'SİYAH DERİ', timestampMs: 1 },
    catalogProducts
  );
  assert.equal(conflict.tier, 'conflict');
  assert.equal(conflict.hasConflict, true);
  assert.equal(conflict.autoSelectAllowed, false);
  assert.equal(conflict.selected, null);

  // Dimension-variant safety: 62*78 must NEVER match 50*54
  const dimMatch = matchVisualStockObservation(
    { nameText: 'D32 10MM - 62*78 SÜNGER', timestampMs: 1 },
    catalogProducts
  );
  assert.equal(dimMatch.selected?.productCode, 'PP005200');

  // Random/garbage visual inputs must produce 0% false positives
  for (const garbage of ['0', '99999', 'XYZZY UNRELATED BLUR', '123', '']) {
    const res = matchVisualStockObservation({ rawFrameText: garbage, nameText: garbage, barcodeValue: garbage, timestampMs: 1 }, catalogProducts);
    assert.equal(res.selected, null, `False positive on "${garbage}"`);
    assert.equal(res.autoSelectAllowed, false);
  }
});

test('Advanced OCR preprocessor: Otsu threshold, dark-label auto-invert, line parser & Vercel CSP CDN allowance', async () => {
  const { computeOtsuThreshold, preprocessFrameForOcr } = await import('../vision/ocr-preprocessor.utils');
  const { parseOcrLinesToLabelFields } = await import('../vision/visual-roi-ocr.utils');

  // Bimodal grayscale (black ink 20, white paper 240)
  const gray = new Uint8Array([20, 20, 20, 240, 240, 240, 240]);
  const thr = computeOtsuThreshold(gray);
  assert.ok(thr >= 20 && thr <= 240);

  // Mostly dark label with white text -> auto_otsu must auto-invert
  const darkRgba = new Uint8ClampedArray(10 * 10 * 4);
  for (let i = 0; i < 100; i++) {
    const v = i < 80 ? 25 : 235;
    darkRgba[i * 4] = darkRgba[i * 4 + 1] = darkRgba[i * 4 + 2] = v;
    darkRgba[i * 4 + 3] = 255;
  }
  const proc = preprocessFrameForOcr({ data: darkRgba, width: 10, height: 10 }, 'auto_otsu');
  assert.equal(proc.inverted, true);

  // Full-frame OCR fallback line splitter
  const parsed = parseOcrLinesToLabelFields('  PP002540 \n SELÜLOZİK TİNER \n 0 ');
  assert.equal(parsed.codeText, 'PP002540');
  assert.equal(parsed.nameText, 'SELÜLOZİK TİNER');

  // Vercel CSP must allow jsDelivr CDN for Tesseract.js worker/WASM/traineddata
  const vercelRaw = readFileSync('vercel.json', 'utf8');
  assert.ok(vercelRaw.includes('https://cdn.jsdelivr.net'), 'vercel.json CSP must allow cdn.jsdelivr.net for Tesseract OCR');
});
