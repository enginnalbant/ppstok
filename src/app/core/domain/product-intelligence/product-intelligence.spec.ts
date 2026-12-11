import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePiProduct,
  classifyPiProduct,
  createDefaultPiCategories,
  DEFAULT_PI_POLICY,
  detectDuplicatePiCategories,
  discoverPiFamilies,
  rollbackPiCategories,
  runPiEvaluationBenchmark
} from './index';

test('Mandatory Scenarios A through G all pass with zero false category creation', () => {
  const report = runPiEvaluationBenchmark(DEFAULT_PI_POLICY);
  assert.equal(report.scenarios.length, 7);
  for (const sc of report.scenarios) {
    assert.equal(sc.passed, true, `Scenario ${sc.scenarioCode} (${sc.title}) failed: ${sc.details}`);
  }
  assert.equal(report.falseCategoryCreationRate, 0);
  assert.equal(report.duplicateDetectionPrecision, 1);
  assert.equal(report.identityAccuracy, 1);
});

test('Extracts structured attributes with provenance from multilingual DIN fastener name', () => {
  const analysis = analyzePiProduct({
    productId: 'p-din',
    productName: 'Bombe Başlı Paslanmaz Çelik Vida M8x30 DIN 7985'
  });
  assert.equal(analysis.productIdentity, 'Screw');
  assert.equal(analysis.productFamily, 'Fasteners');
  assert.equal(analysis.productSubtype, 'Pan Head Screw');
  assert.equal(analysis.attributes.some(a => a.key === 'material' && a.value === 'Stainless Steel'), true);
  assert.equal(analysis.attributes.some(a => a.key === 'diameter' && a.value === 'M8'), true);
  assert.equal(analysis.attributes.some(a => a.key === 'length' && a.value === '30'), true);
  assert.equal(analysis.attributes.some(a => a.key === 'standard' && a.value === 'DIN 7985'), true);
});

test('Conflicting context blocks automatic classification even when product name is specific', () => {
  const taxonomy = createDefaultPiCategories();
  const res = classifyPiProduct(
    {
      productId: 'p-conflict',
      productName: 'Bombe Başlı Vida M8x30',
      description: 'DIN 934 Altı Köşe Somun Paslanmaz Çelik'
    },
    taxonomy,
    DEFAULT_PI_POLICY
  );
  assert.equal(res.conflictDetected, true);
  assert.equal(res.decision, 'HUMAN_REVIEW_REQUIRED');
  assert.equal(res.requiresReview, true);
});

test('Family discovery obeys conservative population guidance (1 product never creates category)', () => {
  const taxonomy = createDefaultPiCategories();
  const families = discoverPiFamilies(
    [{ productId: 'rare-1', productName: 'Özel Prototip Lazer Sensör Modülü Z7' }],
    taxonomy,
    DEFAULT_PI_POLICY
  );
  assert.equal(families.length, 1);
  assert.equal(families[0].shouldCreateCategory, false);
  assert.equal(families[0].necessityVerdict, 'SINGLE_PRODUCT_NO_AUTO_CATEGORY');
});

test('Duplicate category detector flags overlapping proposals and rollback restores snapshot', () => {
  const v1 = createDefaultPiCategories();
  const withDup = [
    ...v1,
    {
      id: 'cat-dup',
      name: 'Pan Head Metric Screws',
      parentId: 'cat-fasteners',
      path: ['Fasteners', 'Screws', 'Pan Head Metric Screws'],
      description: 'Bombe başlı / pan head metrik vidalar',
      lifecycleState: 'PROPOSED' as const,
      expectedIdentities: ['Screw'],
      expectedFamily: 'Fasteners',
      version: 2
    }
  ];
  const dups = detectDuplicatePiCategories(withDup);
  assert.equal(dups.length > 0, true);

  const restored = rollbackPiCategories(
    [{ version: 1, timestamp: '2026-12-11T00:00:00Z', reason: 'init', actor: 'SYSTEM', categories: v1 }],
    1
  );
  assert.ok(restored);
  assert.equal(restored.length, v1.length);
});
