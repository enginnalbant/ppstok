import test from 'node:test';
import assert from 'node:assert/strict';
import type { StokKarti } from '../../../models';
import { classifyCameraScene } from '../vision/scene-classifier.utils';
import { buildAiComparisonReport, buildLivePipelineStages } from '../intelligence/ai-evidence-comparator.utils';
import { matchVisualStockObservation } from '../recognition/visual-stock-matcher.utils';

const sampleProducts: StokKarti[] = [
  { id: 'p1', productCode: 'PP002540', productName: 'SELÜLOZİK TİNER', unit: 'Adet', initialQty: 10, safetyStock: 2 },
  { id: 'p2', productCode: 'PP010101010000', productName: 'PILATES SPOR ALETİ - COMBO CADILLAC REFORMER', unit: 'Adet', initialQty: 3, safetyStock: 1 },
  { id: 'p3', productCode: 'PP005205', productName: 'D32 10MM - 100*100 SÜNGER', unit: 'Adet', initialQty: 5, safetyStock: 1 },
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
  assert.ok(stages[6].titleTr.includes('Sıralı'));
});
