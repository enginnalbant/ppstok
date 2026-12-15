import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ingestCatalog,
  CatalogCodeResolver,
  normalizeTurkishPreserve,
  foldTurkishToAscii,
  parseProductName,
  extractCatalogVocabulary,
  expandQueryWithAliases,
  extractTechnicalAttributes,
  areVariantsDistinct,
  CatalogKnowledgeGraph,
  CatalogHybridIndex,
  CatalogAiKnowledgeGateway,
  resolveCameraRecognition,
  CatalogFeedbackLearningEngine,
  CatalogKnowledgeVersionManager,
} from '../catalog-knowledge.barrel';

const snap = JSON.parse(readFileSync('docs/aisrp/catalog/catalog-snapshot.json', 'utf8'));
const records = ingestCatalog(snap.records);
const codeResolver = new CatalogCodeResolver(records);
const graph = new CatalogKnowledgeGraph();
graph.buildFromCatalog(records);
const hybridIndex = new CatalogHybridIndex();
hybridIndex.indexCatalog(records);
const gateway = new CatalogAiKnowledgeGateway(codeResolver, hybridIndex, graph);

test('Phase 3: Turkish-preserving normalization, vocabulary & alias expansion', () => {
  assert.equal(normalizeTurkishPreserve('  pilates spor aleti - siyah  '), 'PİLATES SPOR ALETİ - SİYAH');
  assert.equal(foldTurkishToAscii('ÇĞİÖŞÜ'), 'CGIOSU');
  const parsed = parseProductName('PILATES SPOR ALETİ - TOWER REFORMER (WOOD)');
  assert.equal(parsed.parentCategory, 'PILATES_EQUIPMENT');
  assert.equal(parsed.productFamily, 'Tower Reformer');
  const vocab = extractCatalogVocabulary(records, 20);
  assert.ok(vocab.size > 10);
  const aliases = expandQueryWithAliases('SİYAH BOLT');
  assert.ok(aliases.some((a) => a.includes('CIVATA')));
});

test('Phase 4: Technical attribute parsing & variant differentiation', () => {
  const m8 = extractTechnicalAttributes('BMB BŞL VİDA M8X80 ZN');
  assert.ok(m8.some((a) => a.key === 'thread' && a.normalizedValue === 'M8'));
  assert.ok(m8.some((a) => a.key === 'length' && a.normalizedValue === '80'));
  assert.ok(m8.some((a) => a.key === 'surface' && a.normalizedValue === 'zinc_plated'));

  const dia = extractTechnicalAttributes('Ø35MM RULMAN');
  assert.ok(dia.some((a) => a.key === 'diameter_mm' && a.normalizedValue === '35'));

  const dim3 = extractTechnicalAttributes('MİNDER 100*100*2CM');
  assert.ok(dim3.some((a) => a.key === 'dimensions_3d_mm' && a.normalizedValue === '1000x1000x20'));

  const dim3mm = extractTechnicalAttributes('PARÇA 12*8,5*11,5MM');
  assert.ok(dim3mm.some((a) => a.key === 'dimensions_3d_mm' && a.normalizedValue === '12x8.5x11.5'));

  assert.equal(areVariantsDistinct('3*20 SUNTA VİDASI', '3*30 SUNTA VİDASI'), true);
});

test('Phase 5: Knowledge graph builds families and blocks auto-verified AI SUBSTITUTE_FOR', () => {
  const stats = graph.getStats();
  assert.ok(stats.nodeCount > 2439);
  assert.ok(stats.familyCount >= 11);
  graph.addEdge({
    id: 'ai-sub-test', source: 'prod:PP010101010000', target: 'prod:PP020101010000',
    relationType: 'SUBSTITUTE_FOR', evidence: 'ai_sim', confidence: 0.91,
    creationMethod: 'ai_inference', verificationStatus: 'verified',
  });
  const edges = graph.getOutgoing('prod:PP010101010000', 'SUBSTITUTE_FOR');
  assert.equal(edges[0].verificationStatus, 'pending_review');
});

test('Phase 6-8: Hybrid index, AI gateway & camera integration (including image.png 12-digit barcode)', () => {
  assert.equal(hybridIndex.exportLocalProjection().length, 2439);
  assert.equal(hybridIndex.getPendingOutboxCount(), 2439);

  // Exact match bypasses AI and is safe for auto action
  const exactCam = resolveCameraRecognition(
    { eventId: 'ev-1', sessionId: 's-1', sequence: 1, channel: 'barcode', rawValue: 'PP200701000000', mode: 'single' },
    gateway,
  );
  assert.equal(exactCam.resolution.status, 'exact_match');
  assert.equal(exactCam.resolution.usedAiReranker, false);
  assert.equal(exactCam.safeForAutoStockAction, true);
  assert.equal(exactCam.nextAction, 'open_product_inspector');

  // image.png observation: 020101010000 (missing PP prefix) -> confirmation-required candidate, never auto stock op
  const missingPrefix = resolveCameraRecognition(
    { eventId: 'ev-2', sessionId: 's-1', sequence: 2, channel: 'barcode', rawValue: '020101010000', mode: 'sequential' },
    gateway,
  );
  assert.equal(missingPrefix.resolution.status, 'probable_match');
  assert.equal(missingPrefix.safeForAutoStockAction, false);
  assert.equal(missingPrefix.nextAction, 'request_user_confirmation');
});

test('Phase 9-10: Feedback approval & knowledge version rollback', () => {
  const fb = new CatalogFeedbackLearningEngine();
  const rec = fb.record({ kind: 'new_alias', rawInput: '020101010000', selectedCode: 'PP020101010000', modelVersion: 'v1', reason: 'missing_pp' });
  assert.equal(fb.lookupApprovedAlias('020101010000'), null);
  assert.equal(fb.approve(rec.feedbackId), true);
  assert.equal(fb.lookupApprovedAlias('020101010000'), 'PP020101010000');
  assert.equal(fb.evaluateReleaseGate('v2', 0.95, 0.005).approved, false);

  const vm = new CatalogKnowledgeVersionManager();
  vm.publish({
    versionId: 'kv-1', sourceCatalogVersion: '2026-12-10', normalizationVersion: '1.0', codeGrammarVersion: '1.0',
    vocabularyVersion: '1.0', attributeSchemaVersion: '1.0', graphVersion: '1.0',
    embeddingModelVersion: 'bge-m3-eval', aiModelVersion: 'v1', createdAt: '2026-12-14T14:00:00Z', verified: true,
  });
  vm.publish({
    versionId: 'kv-2', sourceCatalogVersion: '2026-12-14', normalizationVersion: '1.1', codeGrammarVersion: '1.1',
    vocabularyVersion: '1.1', attributeSchemaVersion: '1.1', graphVersion: '1.1',
    embeddingModelVersion: 'bge-m3-eval', aiModelVersion: 'v2', createdAt: '2026-12-14T15:00:00Z', verified: false,
  });
  assert.equal(vm.getActive()?.versionId, 'kv-2');
  assert.equal(vm.rollbackToPreviousVerified()?.versionId, 'kv-1');
});
