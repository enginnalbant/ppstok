import test from 'node:test';
import assert from 'node:assert/strict';
import type { StokKarti } from '../../../models';
import { classifyCameraScene } from '../vision/scene-classifier.utils';
import { extractCreateWorkerFn } from '../vision/tesseract-worker-factory.utils';
import { computeNormalizedScanRoi } from '../vision/scan-region-preset.utils';
import { buildAiComparisonReport, buildLivePipelineStages } from '../intelligence/ai-evidence-comparator.utils';
import { matchVisualStockObservation } from '../recognition/visual-stock-matcher.utils';

const sampleProducts: StokKarti[] = [
  { id: 'p1', productCode: 'PP002540', productName: 'SELÜLOZİK TİNER', unit: 'Adet', initialQty: 10, safetyStock: 2, barcode: '012345678905' },
  { id: 'p2', productCode: 'PP010101010000', productName: 'PILATES SPOR ALETİ - COMBO CADILLAC REFORMER', unit: 'Adet', initialQty: 3, safetyStock: 1 },
  { id: 'p3', productCode: 'PP005205', productName: 'D32 10MM - 100*100 SÜNGER', unit: 'Adet', initialQty: 5, safetyStock: 1 },
  { id: 'p4', productCode: 'PP0007200', productName: '8MM CIRCIR KOMBİNE ANAHTAR', unit: 'Adet', initialQty: 12, safetyStock: 2 },
];

test('Scene Classifier identifies blurry frames, BarcoPro labels, and product family hints', () => {
  const blurry = classifyCameraScene({ quality: { width: 640, height: 480, sharpnessScore: 10, brightnessScore: 120, contrastScore: 40, isBlurry: true, isLowContrast: false, needsEnhancement: true } });
  assert.equal(blurry.sceneKind, 'blurry_or_dark');
  assert.ok(blurry.readinessScore < 40);

  const label = classifyCameraScene({
    layoutDetected: true,
    codeText: 'PP010101010000',
    nameText: 'PILATES SPOR ALETİ - COMBO CADILLAC REFORMER',
  });
  assert.equal(label.sceneKind, 'barcopro_label');
  assert.equal(label.detectedTargets.familyHint, 'Combo Cadillac Reformer');
  assert.ok(label.readinessScore >= 90);
});

test('5-Axis AI Evidence Comparator scores multi-signal match and blocks conflicts', () => {
  const obs = { codeText: 'PP002540', nameText: 'SELÜLOZİK TİNER', layoutDetected: true, passUsed: 'roi' as const, ocrConfidence: 94, durationMs: 180, timestampMs: 1 };
  const match = matchVisualStockObservation(obs, sampleProducts);
  const report = buildAiComparisonReport(obs, match);
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].codeScore, 100);
  assert.equal(report.rows[0].nameScore, 100);
  assert.ok(report.rows[0].totalScore >= 85);

  const stages = buildLivePipelineStages({
    cameraActive: true, isBlurry: false, isObserving: false, obs, match, sessionMode: 'sequential',
  });
  assert.equal(stages.length, 7);
  assert.equal(stages[6].state, 'passed');
  assert.ok(stages[6].titleTr.includes('Çoklu'));
});

test('extractCreateWorkerFn resolves ESM, CommonJS default, double-default, and global Tesseract wrappers', () => {
  const fakeFn = async () => ({ recognize: async () => ({}), terminate: async () => undefined });
  assert.equal(extractCreateWorkerFn({ createWorker: fakeFn }, {}), fakeFn);
  assert.equal(extractCreateWorkerFn({ default: { createWorker: fakeFn } }, {}), fakeFn);
  assert.equal(extractCreateWorkerFn({ default: { default: { createWorker: fakeFn } } }, {}), fakeFn);
  assert.equal(extractCreateWorkerFn({}, { Tesseract: { createWorker: fakeFn } }), fakeFn);
  assert.equal(extractCreateWorkerFn({}, {}), null);
});

test('Sequential priority matcher accepts single valid signal in order: 1. Barcode -> 2. Stock Code -> 3. Product Name', () => {
  // 1. Barcode alone (0-prefixed EAN-13 vs stored 12-digit UPC-A) -> immediate auto-match
  const byBarcode = matchVisualStockObservation({ barcodeValue: '0012345678905', layoutDetected: true, passUsed: 'barcode_only', timestampMs: 1 }, sampleProducts);
  assert.equal(byBarcode.autoSelectAllowed, true);
  assert.equal(byBarcode.matchedStage, 'barcode');
  assert.equal(byBarcode.selected?.productCode, 'PP002540');

  // Verify steps 3 & 5 are cleanly 'skipped' (not required) and steps 4, 6, 7 are 'passed' on barcode-only match
  const stages = buildLivePipelineStages({
    cameraActive: true, isBlurry: false, isObserving: false,
    obs: { barcodeValue: '0012345678905', layoutDetected: true, passUsed: 'barcode_only', timestampMs: 1 },
    match: byBarcode, sessionMode: 'single',
  });
  assert.equal(stages[2].state, 'skipped'); // Step 3: Etiket Bölge Tespiti (not required)
  assert.equal(stages[3].state, 'passed');  // Step 4: Barkod & OCR Motoru
  assert.equal(stages[4].state, 'skipped'); // Step 5: Katalog Grameri & Nitelik (not required)
  assert.equal(stages[6].state, 'passed');  // Step 7: Tekli Ürün Kilidi

  // 2. Stock code alone -> immediate auto-match
  const byCode = matchVisualStockObservation({ codeText: 'PP0007200', timestampMs: 1 }, sampleProducts);
  assert.equal(byCode.autoSelectAllowed, true);
  assert.equal(byCode.matchedStage, 'code');
  assert.equal(byCode.selected?.productCode, 'PP0007200');

  // 3. Product name alone -> immediate auto-match
  const byName = matchVisualStockObservation({ nameText: '8MM CIRCIR KOMBİNE ANAHTAR', timestampMs: 1 }, sampleProducts);
  assert.equal(byName.autoSelectAllowed, true);
  assert.equal(byName.matchedStage, 'name');
  assert.equal(byName.selected?.productCode, 'PP0007200');
});

test('computeNormalizedScanRoi matches 10x3 cm (3.33:1) single-label and 10x6 cm multi-label proportions', () => {
  const single = computeNormalizedScanRoi(1920, 1080, 'single_10x3');
  const pxRatioSingle = (single.width * 1920) / (single.height * 1080);
  assert.ok(Math.abs(pxRatioSingle - 10 / 3) < 0.05, `Expected ~3.33 ratio, got ${pxRatioSingle}`);

  const multi = computeNormalizedScanRoi(1920, 1080, 'multi_10x6');
  const pxRatioMulti = (multi.width * 1920) / (multi.height * 1080);
  assert.ok(Math.abs(pxRatioMulti - 10 / 6) < 0.05, `Expected ~1.67 ratio, got ${pxRatioMulti}`);
});
