import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { RecognitionEvent, StokKarti } from '../../../models';
import {
  generateOcrCorrectionCandidates, normalizeBarcodeCanonical, normalizeProductName,
  normalizeSkuCanonical, parseTechnicalQueryAttributes, validateBarcodeCheckDigit
} from '../identity/normalizer.utils';
import {
  buildIdentifierRegistry, createPendingIdentifierAssociation, getProductIdentifiers
} from '../identity/identifier-registry.utils';
import { buildAisrpIndexFabric, queryExact, querySemanticVector } from '../indexing/multi-layer-index.utils';
import { AisrpLocalIndexStore, isLocalCatalogStale, toLocalCatalogEntry } from '../indexing/local-indexeddb.utils';
import {
  addGraphEdgeSafe, buildProductKnowledgeGraph, makeGraphNodeId, traverseProductRelations
} from '../graph/knowledge-graph.utils';
import { universalSemanticStockSearch, type AiRerankProvider } from '../intelligence/ai-gateway.utils';
import {
  approveFeedbackRecord, DEFAULT_AISRP_MODELS, partitionFeedbackByVerification,
  promoteApprovedFeedbackToAlias, recordRecognitionFeedback, rollbackModelVersion
} from '../intelligence/learning-engine.utils';
import { resolveStockIdentity } from '../identity/stock-resolver.utils';

function makeProduct(overrides: Partial<StokKarti> & { id: string; productCode: string; productName: string }): StokKarti {
  return { unit: 'Adet', safetyStock: 10, initialQty: 50, ...overrides };
}

function makeEvent(overrides: Partial<RecognitionEvent> & { rawValue: string }): RecognitionEvent {
  return {
    eventId: 'evt-1', sessionId: 'sess-1', sequence: 1, source: 'barcode',
    timestamp: Date.now(), ...overrides
  };
}

const CATALOG: StokKarti[] = [
  makeProduct({
    id: 'p-screw-m8', productCode: 'VD-M8-30-ZN', productName: 'Bombe Başlı Vida M8x30 Galvanizli',
    barcode: '0012345678905', sku: 'BMB-M8/30.ZN', mpn: 'DIN7380-M8X30-ZN',
    category: 'Bağlantı Elemanları', manufacturer: 'InoxFix', variantOfId: 'fam-m8-screw', initialQty: 5
  }),
  makeProduct({
    id: 'p-bolt-m8', productCode: 'CV-M8-30-ZN', productName: 'Altıköşe Civata M8x30 Galvanizli Çelik',
    barcode: '8690000000012', sku: 'HEX-M8/30.ZN', mpn: 'DIN933-M8X30-ZN',
    category: 'Bağlantı Elemanları', manufacturer: 'InoxFix', variantOfId: 'fam-m8-screw', initialQty: 500
  }),
  makeProduct({
    id: 'p-bearing-6204', productCode: 'RL-6204-2RS', productName: 'SKF 6204 2RS Sabit Bilyalı Rulman',
    barcode: '7316577001614', sku: 'SKF/6204-2RS', mpn: '6204-2RSH',
    category: 'Rulmanlar', manufacturer: 'SKF', initialQty: 20
  }),
  makeProduct({
    id: 'p-washer-m8', productCode: 'PL-M8-ZN', productName: 'Düz Pul M8 Galvanizli',
    sku: 'PUL-M8.ZN', category: 'Bağlantı Elemanları', initialQty: 1000
  })
];

describe('AISRP Normalizer & Attribute Parsing', () => {
  it('preserves leading zeros in barcodes, SKU punctuation, Turkish chars, and OCR candidates', () => {
    assert.equal(normalizeBarcodeCanonical('  0012345678905 \n'), '0012345678905');
    assert.equal(normalizeSkuCanonical('  bmb - m8 / 30 . zn '), 'BMB-M8/30.ZN');
    assert.equal(normalizeProductName('İğne Şişe Çelik Ölçüm Ürünü'), 'igne sise celik olcum urunu');
    const ocr = generateOcrCorrectionCandidates('O8I5');
    assert.equal(ocr[0], 'O8I5');
    assert.ok(ocr.includes('08I5') && ocr.includes('OBIS') || ocr.includes('08I5'));
    assert.ok(ocr.length <= 12);
    assert.equal(validateBarcodeCheckDigit('0012345678905', 'EAN_13').valid, true);
    assert.equal(validateBarcodeCheckDigit('0012345678909', 'EAN_13').valid, false);
  });

  it('extracts normalized technical attributes from Turkish & abbreviated queries', () => {
    const a1 = parseTechnicalQueryAttributes('BMB BŞL VİDA M8X30 ZN');
    assert.equal(a1.diameter, 'M8');
    assert.equal(a1.length, '30mm');
    assert.equal(a1.headType, 'bombe');
    assert.equal(a1.surface, 'zinc');
    assert.equal(a1.productType, 'screw');
    const a2 = parseTechnicalQueryAttributes('6204 2RS rulman');
    assert.equal(a2.bearingCode, '6204');
    assert.equal(a2.seal, '2RS');
    assert.equal(a2.productType, 'bearing');
  });
});

describe('AISRP Multi-Identifier Registry & Tenant Isolation', () => {
  it('supports multiple identifiers per product, tenant isolation, uniqueness conflicts, and pending AI links', () => {
    const regA = buildIdentifierRegistry(CATALOG, {
      tenantId: 'tenant-a',
      aliases: [{ productId: 'p-screw-m8', value: 'OLD-VIDA-08', verificationStatus: 'verified' }],
      historicalCodes: [{ productId: 'p-screw-m8', value: 'HIST-M8-01' }],
      packagingCodes: [{ productId: 'p-screw-m8', value: '10012345678902' }]
    });
    assert.equal(regA.conflicts.length, 0);
    const pIds = getProductIdentifiers(regA.records, 'tenant-a', 'p-screw-m8');
    assert.ok(pIds.length >= 6);
    assert.equal(getProductIdentifiers(regA.records, 'tenant-b', 'p-screw-m8').length, 0);

    const aiLink = createPendingIdentifierAssociation({
      tenantId: 'tenant-a', productId: 'p-screw-m8', scheme: 'ALIAS', rawValue: 'OCR-M8', source: 'ocr'
    });
    assert.equal(aiLink.verificationStatus, 'pending');

    const conflictReg = buildIdentifierRegistry([
      makeProduct({ id: 'x1', productCode: 'X1', productName: 'A', barcode: '0012345678905' }),
      makeProduct({ id: 'x2', productCode: 'X2', productName: 'B', barcode: '0012345678905' })
    ], { tenantId: 'tenant-a' });
    assert.equal(conflictReg.conflicts.length, 1);
    assert.deepEqual(conflictReg.conflicts[0].productIds.sort(), ['x1', 'x2']);
  });
});

describe('AISRP Stock Resolver, Semantic Search & Stock-Qty Invariance', () => {
  const reg = buildIdentifierRegistry(CATALOG, {
    tenantId: 't1',
    aliases: [{ productId: 'p-screw-m8', value: 'ESKI-VIDA-8', verificationStatus: 'verified' }]
  });
  const fabric = buildAisrpIndexFabric(CATALOG, reg.records, 't1');
  const graph = buildProductKnowledgeGraph({ tenantId: 't1', products: CATALOG, identifiers: reg.records });

  it('bypasses AI on exact verified identifier (aiUsed=false) and rejects invalid checksum', () => {
    let aiCalled = false;
    const rogueProvider: AiRerankProvider = {
      name: 'rogue',
      rerank: (req) => { aiCalled = true; return req.candidates.reverse(); }
    };
    const exact = resolveStockIdentity(
      makeEvent({ rawValue: '0012345678905', format: 'EAN_13', source: 'barcode' }),
      { tenantId: 't1', fabric, graph, aiProvider: rogueProvider }
    );
    assert.equal(exact.status, 'exact_match');
    assert.equal(exact.matchedProductId, 'p-screw-m8');
    assert.equal(exact.aiUsed, false);
    assert.equal(exact.indexPath, 'exact');
    assert.equal(aiCalled, false);

    const invalid = resolveStockIdentity(
      makeEvent({ rawValue: '0012345678909', format: 'EAN_13', source: 'barcode' }),
      { tenantId: 't1', fabric, graph }
    );
    assert.equal(invalid.status, 'invalid_input');
    assert.equal(invalid.aiUsed, false);
    assert.equal(invalid.matchedProductId, undefined);
  });

  it('resolves attribute-aware semantic queries accurately', () => {
    const q1 = universalSemanticStockSearch('BMB BŞL VİDA M8X30 ZN', fabric, { graph });
    assert.equal(q1.candidates[0]?.productId, 'p-screw-m8');
    const q2 = universalSemanticStockSearch('6204 2RS', fabric, { graph });
    assert.equal(q2.candidates[0]?.productId, 'p-bearing-6204');
    const q3 = universalSemanticStockSearch('galvanizli civata M8x30', fabric, { graph });
    assert.equal(q3.candidates[0]?.productId, 'p-bolt-m8');
    assert.ok(q1.summaryTr.includes('VD-M8-30-ZN') && q1.summaryEn.includes('VD-M8-30-ZN'));
  });

  it('returns ambiguous_match when top-2 candidates compete closely and ignores initialQty', () => {
    const twinA = makeProduct({ id: 'twin-a', productCode: 'TW-A', productName: 'Civata M10x40 Paslanmaz A2', initialQty: 0, safetyStock: 0 });
    const twinB = makeProduct({ id: 'twin-b', productCode: 'TW-B', productName: 'Civata M10x40 Paslanmaz A2', initialQty: 99999, safetyStock: 5000 });
    const twinReg = buildIdentifierRegistry([twinA, twinB], { tenantId: 't-qty' });
    const twinFabric = buildAisrpIndexFabric([twinA, twinB], twinReg.records, 't-qty');

    const sem = universalSemanticStockSearch('M10x40 paslanmaz civata', twinFabric, { tenantId: 't-qty' });
    assert.equal(sem.candidates.length, 2);
    assert.equal(sem.candidates[0].score, sem.candidates[1].score);

    const resolved = resolveStockIdentity(
      makeEvent({ rawValue: 'M10x40 paslanmaz civata', source: 'manual' }),
      { tenantId: 't-qty', fabric: twinFabric }
    );
    assert.equal(resolved.status, 'ambiguous_match');
    assert.ok(resolved.competingCandidates.length >= 2);
    assert.ok(queryExact(fabric, '0012345678905').length === 1);
    assert.ok(querySemanticVector(fabric, '6204 2RS').length >= 1);
  });
});

describe('AISRP Knowledge Graph, Learning Engine & Local IndexedDB Store', () => {
  it('traverses graph relations and never promotes inferred SIMILAR_TO to SUBSTITUTE_FOR', () => {
    const graph = buildProductKnowledgeGraph({
      tenantId: 't1', products: CATALOG,
      warehouses: [{ productId: 'p-screw-m8', warehouseId: 'WH-MAIN', locationId: 'A-01' }],
      batches: [{ productId: 'p-screw-m8', batchNumber: 'LOT-2026-01', serialNumber: 'SN-001' }]
    });
    const traversal = traverseProductRelations(graph, makeGraphNodeId('Product', 'p-screw-m8'), { maxDepth: 2 });
    assert.ok(traversal.traversedEdges.some((e) => e.relationType === 'SIMILAR_TO' && e.verificationStatus === 'pending'));
    assert.equal(traversal.traversedEdges.some((e) => e.relationType === 'SUBSTITUTE_FOR'), false);

    const blocked = addGraphEdgeSafe(graph, {
      id: 'bad-sub', tenantId: 't1', fromNodeId: makeGraphNodeId('Product', 'p-screw-m8'),
      relationType: 'SUBSTITUTE_FOR', toNodeId: makeGraphNodeId('Product', 'p-bolt-m8'),
      source: 'inferred_similarity', confidence: 0.8, verificationStatus: 'verified', createdAt: new Date().toISOString()
    });
    assert.equal(blocked, false);
  });

  it('records deduplicated feedback, promotes only verified aliases, and rolls back models', () => {
    const r1 = recordRecognitionFeedback([], {
      tenantId: 't1', eventId: 'e-10', originalInput: 'V8-30', recognitionOutput: 'V8-30',
      candidateProductIds: ['p-screw-m8'], selectedProductId: 'p-screw-m8', addedAlias: 'V8-30', reason: 'operator_select'
    });
    const r2 = recordRecognitionFeedback(r1.records, {
      tenantId: 't1', eventId: 'e-10', originalInput: 'V8-30', recognitionOutput: 'V8-30',
      candidateProductIds: ['p-screw-m8'], selectedProductId: 'p-screw-m8', addedAlias: 'V8-30', reason: 'operator_select'
    });
    assert.equal(r2.deduplicated, true);
    assert.equal(r2.records.length, 1);
    assert.equal(promoteApprovedFeedbackToAlias(r1.record, []).promoted, null);

    const approved = approveFeedbackRecord(r2.records, r1.record.id);
    const parts = partitionFeedbackByVerification(approved);
    assert.equal(parts.verified.length, 1);
    assert.equal(parts.pending.length, 0);
    const promoted = promoteApprovedFeedbackToAlias(parts.verified[0], []);
    assert.equal(promoted.promoted?.verificationStatus, 'verified');
    assert.equal(promoted.promoted?.canonicalValue, 'V8-30');

    const rb = rollbackModelVersion(DEFAULT_AISRP_MODELS, 'ocr-paddle');
    assert.equal(rb.rolledBack?.version, '2.6.0');
    assert.equal(rb.rolledBack?.status, 'rolled_back');
  });

  it('supports local catalog delta sync, staleness detection, and offline queue in Node fallback', async () => {
    const store = new AisrpLocalIndexStore('test_aisrp_db');
    assert.equal(await store.init(), 'memory');
    assert.equal(store.isStale(), true);
    const syncedAt = '2026-12-14T10:00:00.000Z';
    const d1 = await store.applyDelta({
      upserts: [toLocalCatalogEntry(CATALOG[0]), toLocalCatalogEntry(CATALOG[1])],
      deletes: [], cursor: 'c-1', syncedAt
    });
    assert.deepEqual(d1, { added: 2, updated: 0, removed: 0 });
    assert.equal(isLocalCatalogStale(syncedAt, 60_000, Date.parse('2026-12-14T10:00:30.000Z')), false);
    assert.equal(isLocalCatalogStale(syncedAt, 60_000, Date.parse('2026-12-14T10:05:00.000Z')), true);

    const d2 = await store.applyDelta({
      upserts: [toLocalCatalogEntry(CATALOG[0], ['NEW-ALIAS'])],
      deletes: [CATALOG[1].id], cursor: 'c-2', syncedAt: '2026-12-14T10:06:00.000Z'
    });
    assert.deepEqual(d2, { added: 0, updated: 1, removed: 1 });
    assert.equal((await store.getCatalogEntries()).length, 1);

    await store.enqueueOfflineOp({ id: 'op-1', type: 'feedback', payload: { ok: true }, createdAt: syncedAt, attempts: 0 });
    assert.equal((await store.getOfflineQueue()).length, 1);
    assert.equal(await store.drainOfflineOp('op-1'), true);
    assert.equal((await store.getOfflineQueue()).length, 0);
  });
});
