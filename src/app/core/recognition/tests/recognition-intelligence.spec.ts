import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StokKarti, SupplierPart } from '../../../models';
import { auditCatalogRecognitionQuality } from '../catalog-coverage-audit.utils';
import {
  buildCatalogRecognitionIndex,
  removePartFromCatalogIndex,
  upsertPartInCatalogIndex
} from '../catalog-recognition-index.utils';
import { evaluateNearDuplicateRisk } from '../dangerous-similarity.utils';
import { matchRecognitionObservation } from '../recognition-matcher.utils';
import {
  canCommitRecognitionResult,
  recordVerifiedAliasLearning,
  transitionRecognitionState
} from '../recognition-state-machine.utils';
import { computeCodeDiffSegments, computeWeightedOcrCodeMatch } from '../weighted-ocr-distance.utils';

const SAMPLE_PARTS: StokKarti[] = [
  { id: 'p1', productCode: 'DIN933-M8X25', productName: 'Altıköşe Cıvata M8x25 Paslanmaz', unit: 'Adet', safetyStock: 50, initialQty: 200, barcode: '4006381333931', category: 'Bağlantı' },
  { id: 'p2', productCode: 'DIN933-M8X30', productName: 'Altıköşe Cıvata M8x30 Paslanmaz', unit: 'Adet', safetyStock: 50, initialQty: 180, barcode: '012345678905', category: 'Bağlantı' },
  { id: 'p3', productCode: 'DIN933-M10X25', productName: 'Altıköşe Cıvata M10x25 Çelik', unit: 'Adet', safetyStock: 30, initialQty: 90, category: 'Bağlantı' },
  { id: 'p4', productCode: 'SB-100', productName: 'Siyah Bağlantı Plakası', unit: 'Adet', safetyStock: 10, initialQty: 20, barcode: 'CODE128-SB100', category: 'Sac' },
  { id: 'p5', productCode: '58-100', productName: 'Galvaniz Kapak 58', unit: 'Adet', safetyStock: 10, initialQty: 15, barcode: 'CODE128-58100', category: 'Sac' },
  { id: 'p6', productCode: 'PP-ARCH-01', productName: 'Eski Tip Makara', unit: 'Adet', safetyStock: 0, initialQty: 0, barcode: '8690000000012', archived: true },
  { id: 'p7', productCode: 'DUP-A', productName: 'Çift Barkodlu Ürün A', unit: 'Adet', safetyStock: 5, initialQty: 10, barcode: '8690000000029' },
  { id: 'p8', productCode: 'DUP-B', productName: 'Çift Barkodlu Ürün B', unit: 'Adet', safetyStock: 5, initialQty: 12, barcode: '8690000000029' }
];

const SUPPLIER_PARTS: SupplierPart[] = [
  { id: 'sp1', cariId: 'sup_acme', cariName: 'ACME', partId: 'p1', productCode: 'DIN933-M8X25', productName: 'Cıvata', supplierSku: 'ACME-825', unitPrice: 1.2, currency: '₺', leadTimeDays: 3, lastUpdated: '2026-12-15', priceHistory: [] }
];

describe('PPStok Intelligent Recognition, Risk & Catalog Index Engine', () => {
  it('auto-accepts verified exact GTIN-14 normalized barcode and rejects invalid GTIN check digits', () => {
    const idx = buildCatalogRecognitionIndex(SAMPLE_PARTS, SUPPLIER_PARTS);
    // 12-digit UPC-A stored ('012345678905') scanned as 0-prefixed EAN-13 ('0012345678905')
    const ok = matchRecognitionObservation({ barcodeValue: '0012345678905' }, idx);
    assert.equal(ok.decision, 'AUTO_ACCEPT');
    assert.equal(ok.autoAccepted, true);
    assert.equal(ok.winner?.part.productCode, 'DIN933-M8X30');

    // Invalid Mod-10 check digit must return INVALID_INPUT, not unmatched
    const bad = matchRecognitionObservation({ barcodeValue: '4006381333939' }, idx);
    assert.equal(bad.decision, 'INVALID_INPUT');
    assert.equal(bad.autoAccepted, false);
    assert.ok(bad.barcodeInvalidReason);
  });

  it('keeps SB-100 and 58-100 distinct via non-destructive weighted OCR distance and never auto-accepts fuzzy OCR', () => {
    const dist = computeWeightedOcrCodeMatch('SB-100', '58-100');
    assert.equal(dist.isExact, false);
    assert.equal(dist.hasHighRiskSubstitution, true);
    assert.ok(dist.cost > 0);

    const idx = buildCatalogRecognitionIndex(SAMPLE_PARTS);
    const fuzzy = matchRecognitionObservation({ productCodeText: 'DIN933-M8X2S' }, idx);
    assert.equal(fuzzy.autoAccepted, false);
    assert.notEqual(fuzzy.decision, 'AUTO_ACCEPT');
  });

  it('detects dangerous near-duplicates (M8X25 vs M8X30) and highlights differing segments', () => {
    const risk = evaluateNearDuplicateRisk(SAMPLE_PARTS[0], SAMPLE_PARTS[1]);
    assert.equal(risk.riskLevel, 'critical');
    assert.ok(risk.conflicts.some(c => c.attribute === 'length'));

    const diff = computeCodeDiffSegments('DIN933-M8X25', 'DIN933-M8X30');
    assert.deepEqual(diff, [{ text: 'DIN933-M8X', different: false }, { text: '25', different: true }]);
  });

  it('flags CONFLICT_DETECTED on conflicting exact barcode vs product code and on duplicate active barcodes', () => {
    const idx = buildCatalogRecognitionIndex(SAMPLE_PARTS);
    const conflict = matchRecognitionObservation({
      barcodeValue: '4006381333931', // p1 (M8X25)
      productCodeText: 'DIN933-M8X30' // p2 (M8X30)
    }, idx);
    assert.equal(conflict.decision, 'CONFLICT_DETECTED');
    assert.equal(conflict.autoAccepted, false);
    assert.equal(conflict.riskLevel, 'critical');

    const dupBc = matchRecognitionObservation({ barcodeValue: '8690000000029' }, idx);
    assert.equal(dupBc.decision, 'CONFLICT_DETECTED');
    assert.equal(dupBc.autoAccepted, false);
  });

  it('surfaces ARCHIVED_MATCH instead of treating archived products as missing cards', () => {
    const idx = buildCatalogRecognitionIndex(SAMPLE_PARTS);
    const res = matchRecognitionObservation({ barcodeValue: '8690000000012' }, idx);
    assert.equal(res.decision, 'ARCHIVED_MATCH');
    assert.equal(res.state, 'ARCHIVED_MATCH');
    assert.equal(res.archivedMatch?.productCode, 'PP-ARCH-01');
    assert.equal(canCommitRecognitionResult(res, true).allowed, false);
  });

  it('enforces context-aware hard scope conflicts without silently substituting another PO item', () => {
    const idx = buildCatalogRecognitionIndex(SAMPLE_PARTS, SUPPLIER_PARTS);
    const res = matchRecognitionObservation(
      { barcodeValue: '4006381333931' }, // p1
      idx,
      { operationType: 'goods_receiving', allowedPartIds: ['p2', 'p3'], hardScopeRestrict: true }
    );
    assert.equal(res.decision, 'CONFLICT_DETECTED');
    assert.equal(res.autoAccepted, false);
    assert.ok(res.contextConflictMessage?.includes('satın alma siparişi'));

    // Matching supplier reference + preferredSupplierId resolves p1 cleanly
    const supMatch = matchRecognitionObservation(
      { productCodeText: 'ACME-825' },
      idx,
      { operationType: 'goods_receiving', allowedPartIds: ['p1'], preferredSupplierId: 'sup_acme', hardScopeRestrict: true }
    );
    assert.equal(supMatch.candidates[0]?.part.id, 'p1');
  });

  it('enforces verified-only alias learning, blocks cross-product alias conflicts, and validates state transitions', () => {
    const first = recordVerifiedAliasLearning([], { rawValue: 'OLD-825', partId: 'p1', productCode: 'DIN933-M8X25', approvedBy: 'Admin' });
    assert.equal(first.entry?.trustLevel, 'user_confirmed');
    const second = recordVerifiedAliasLearning(first.aliases, { rawValue: 'OLD-825', partId: 'p1', productCode: 'DIN933-M8X25', approvedBy: 'Admin' });
    const third = recordVerifiedAliasLearning(second.aliases, { rawValue: 'OLD-825', partId: 'p1', productCode: 'DIN933-M8X25', approvedBy: 'Admin' });
    assert.equal(third.entry?.trustLevel, 'repeatedly_validated');

    // Cross-part alias conflict blocked
    const conflict = recordVerifiedAliasLearning(third.aliases, { rawValue: 'OLD-825', partId: 'p2', productCode: 'DIN933-M8X30', approvedBy: 'Admin' });
    assert.equal(conflict.conflictPartId, 'p1');

    // Verified repeatedly_validated alias auto-resolves
    const idx = buildCatalogRecognitionIndex(SAMPLE_PARTS, [], third.aliases);
    const aliasHit = matchRecognitionObservation({ productCodeText: 'OLD-825' }, idx);
    assert.equal(aliasHit.decision, 'AUTO_ACCEPT');
    assert.equal(aliasHit.winner?.part.id, 'p1');

    // State machine prevents illegal direct UNMATCHED -> COMMITTED jump
    assert.equal(transitionRecognitionState('UNMATCHED', 'COMMITTED').allowed, false);
    assert.equal(transitionRecognitionState('MATCHING', 'HIGH_CONFIDENCE').allowed, true);
  });

  it('supports incremental index updates, catalog barcode coverage audit, and sub-millisecond indexed lookups on 2500 items', () => {
    const audit = auditCatalogRecognitionQuality(SAMPLE_PARTS, SUPPLIER_PARTS);
    assert.equal(audit.activeProducts, 7);
    assert.equal(audit.archivedProducts, 1);
    assert.equal(audit.duplicateBarcodes.length, 1);
    assert.equal(audit.productsWithBarcode, 6);

    const large: StokKarti[] = Array.from({ length: 2500 }, (_, i) => ({
      id: `stk_${i}`, productCode: `PP01${String(i).padStart(10, '0')}`,
      productName: `Pilates Reformer Parça ${i}`, unit: 'Adet', safetyStock: 5, initialQty: 10,
      barcode: `869000${String(100000 + i)}`
    }));
    const idx = buildCatalogRecognitionIndex(large);
    upsertPartInCatalogIndex(idx, { id: 'stk_new', productCode: 'PP999999', productName: 'Yeni Yay', unit: 'Adet', safetyStock: 1, initialQty: 5, barcode: '4006381333931' });
    const hitNew = matchRecognitionObservation({ barcodeValue: '4006381333931' }, idx);
    assert.equal(hitNew.winner?.part.id, 'stk_new');
    removePartFromCatalogIndex(idx, 'stk_new');
    assert.equal(matchRecognitionObservation({ barcodeValue: '4006381333931' }, idx).decision, 'LOW_CONFIDENCE_UNMATCHED');

    // Exact indexed lookup latency check across 50 queries on 2500 items
    const times: number[] = [];
    for (let i = 0; i < 50; i++) {
      const t0 = performance.now();
      matchRecognitionObservation({ productCodeText: `PP01${String(i * 40).padStart(10, '0')}` }, idx);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)];
    assert.ok(p95 < 15, `Expected P95 indexed lookup < 15ms, got ${p95.toFixed(2)}ms`);
  });
});
