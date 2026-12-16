import test from 'node:test';
import assert from 'node:assert/strict';
import type { InventoryLedgerEntry, StockItem, StockLocation, StokHareketi, StokKarti, Warehouse } from '../../../models';
import {
  addUniqueMultiScanItem, buildQuickCardEditPlan, buildQuickScanMovement,
  computeAuthoritativeStockSummary, getRecentMovementsForProduct, getReconciledLastTransactions, removeMultiScanItem,
} from '../sessions/scan-action-helpers.utils';
import { buildAtomicQuickReceiptOps, formatAisrpReceiptNumber } from '../sessions/atomic-quick-receipt.utils';
import { matchVisualStockObservation } from '../recognition/visual-stock-matcher.utils';
import { auditCatalogIdentifierDuplicates } from '../recognition/visual-catalog-index.utils';
import { buildLivePipelineStages } from '../intelligence/ai-evidence-comparator.utils';
import {
  beginRecognitionAttempt, canStartRecognitionAttempt, createLockMachine,
  isAttemptCurrent, transitionLifecycle, transitionToLocked, unlockLockMachine,
} from '../sessions/lock-state-machine.utils';

const cardA: StokKarti = { id: 'stk-a', productCode: 'PP002540', productName: 'SELÜLOZİK TİNER', unit: 'Adet', initialQty: 12, safetyStock: 3, barcode: '8690000000012' };
const cardB: StokKarti = { id: 'stk-b', productCode: 'PPOFS007', productName: 'SEPARATÖR PLASTİK 1-31 RAKAM', unit: 'Adet', initialQty: 5, safetyStock: 2 };
const cardDupBc: StokKarti = { id: 'stk-dup', productCode: 'PP999001', productName: 'TİNER YEDEK KART', unit: 'Adet', initialQty: 4, safetyStock: 1, barcode: '8690000000012' };
const cardArchived: StokKarti = { id: 'stk-arch', productCode: 'PPOLD001', productName: 'ESKİ ÜRÜN', unit: 'Adet', initialQty: 0, safetyStock: 0, barcode: '8690000000098', archived: true };

test('Eliminates last-write-wins: duplicate active barcodes/codes return AMBIGUOUS_MATCH & archived items return ARCHIVED_MATCH', () => {
  const catalog = [cardA, cardB, cardDupBc, cardArchived];
  const ambBc = matchVisualStockObservation({ barcodeValue: '8690000000012', timestampMs: 1 }, catalog);
  assert.equal(ambBc.outcome, 'AMBIGUOUS_MATCH');
  assert.equal(ambBc.autoSelectAllowed, false);
  assert.equal(ambBc.selected, null);
  assert.equal(ambBc.candidates.length, 2, 'Both duplicate active cards must be returned');

  const dupCodeCatalog = [cardB, { ...cardB, id: 'stk-b-dup', productName: 'SEPARATÖR KOPYA' }];
  const ambCode = matchVisualStockObservation({ codeText: 'PPOFS007', timestampMs: 1 }, dupCodeCatalog);
  assert.equal(ambCode.outcome, 'AMBIGUOUS_MATCH');
  assert.equal(ambCode.autoSelectAllowed, false);
  assert.equal(ambCode.candidates.length, 2);

  const arch = matchVisualStockObservation({ barcodeValue: '8690000000098', timestampMs: 1 }, catalog);
  assert.equal(arch.outcome, 'ARCHIVED_MATCH');
  assert.equal(arch.autoSelectAllowed, false);

  const audit = auditCatalogIdentifierDuplicates(catalog);
  assert.equal(audit.duplicateActiveBarcodes.length, 1);
  assert.equal(audit.missingBarcodeCount, 1);

  // Shadow duplicate DB copy (same productCode + same productName, different doc ID) collapses cleanly to 1 EXACT_MATCH
  const shadowCatalog = [
    { ...cardA, id: 'stk-a-shadow', initialQty: 0, barcode: undefined },
    cardA,
  ];
  const shadowRes = matchVisualStockObservation({ codeText: 'PP002540', timestampMs: 1 }, shadowCatalog);
  assert.equal(shadowRes.outcome, 'EXACT_MATCH');
  assert.equal(shadowRes.autoSelectAllowed, true);
  assert.equal(shadowRes.selected?.id, 'stk-a');
});

test('computeAuthoritativeStockSummary aggregates multi-location StockItem balances with legacy fallback', () => {
  const warehouses: Warehouse[] = [{ id: 'wh1', code: 'WH1', name: 'Merkez Depo', totalCapacity: 1000, active: true }, { id: 'wh2', code: 'WH2', name: 'Üretim', totalCapacity: 500, active: true }];
  const locs: StockLocation[] = [
    { id: 'loc1', warehouseId: 'wh1', code: 'A-01', name: 'Raf A1', active: true },
    { id: 'loc2', warehouseId: 'wh2', code: 'B-02', name: 'Raf B2', active: true },
  ];
  const stockItems: StockItem[] = [
    { id: 'si1', partId: 'stk-a', productCode: 'PP002540', productName: 'SELÜLOZİK TİNER', warehouseId: 'wh1', locationId: 'loc1', quantity: 100, reservedQty: 15, status: 'OK', barcode: 'INV-SI-1', unitCost: 10, updatedAt: '2026-12-15T10:00:00Z' },
    { id: 'si2', partId: 'stk-a', productCode: 'PP002540', productName: 'SELÜLOZİK TİNER', warehouseId: 'wh2', locationId: 'loc2', quantity: 25, reservedQty: 5, status: 'OK', barcode: 'INV-SI-2', unitCost: 10, updatedAt: '2026-12-15T10:00:00Z' },
  ];
  const sum = computeAuthoritativeStockSummary(cardA, stockItems, warehouses, locs);
  assert.equal(sum.source, 'stock_items');
  assert.equal(sum.totalStock, 125);
  assert.equal(sum.reservedStock, 20);
  assert.equal(sum.availableStock, 105);
  assert.equal(sum.locations.length, 2);

  // Legacy fallback when no StockItem exists
  const legacy = computeAuthoritativeStockSummary(cardB, stockItems, warehouses, locs);
  assert.equal(legacy.source, 'legacy_fallback');
  assert.equal(legacy.totalStock, 5);
  assert.equal(legacy.availableStock, 5);
});

test('getReconciledLastTransactions deduplicates ledger + legacy movements and returns latest 3', () => {
  const ledger: InventoryLedgerEntry[] = [
    { id: 'led-1', transactionId: 'tx-1', idempotencyKey: 'k1', operationType: 'RECEIVE', partId: 'stk-a', productCode: 'PP002540', productName: 'TİNER', quantityDelta: 20, previousQty: 105, resultingQty: 125, timestamp: '2026-12-15T12:00:00Z', actor: 'Ali', documentRef: 'FS-2026-00010', reason: 'Mal kabul' },
    { id: 'led-2', transactionId: 'tx-2', idempotencyKey: 'k2', operationType: 'ISSUE', partId: 'stk-a', productCode: 'PP002540', productName: 'TİNER', quantityDelta: -5, previousQty: 110, resultingQty: 105, timestamp: '2026-12-14T11:00:00Z', actor: 'Ali', documentRef: 'FS-2026-00009', reason: 'Üretim' },
  ];
  const legacy: StokHareketi[] = [
    // Duplicate of led-1 (same fisNo & signed delta +20) -> MUST be deduplicated
    { id: 'mv-dup', date: '2026-12-15', transactionAt: '2026-12-15T12:00:00Z', fisNo: 'FS-2026-00010', type: 'Giriş', productCode: 'PP002540', productName: 'TİNER', quantity: 20, location: 'Depo', personel: 'Ali', resultingQty: 125 },
    { id: 'mv-old1', date: '2026-12-12', transactionAt: '2026-12-12T09:00:00Z', fisNo: 'F-OLD-1', type: 'Giriş', productCode: 'PP002540', productName: 'TİNER', quantity: 10, location: 'Depo', personel: 'Veli', resultingQty: 110 },
    { id: 'mv-old2', date: '2026-12-01', transactionAt: '2026-12-01T09:00:00Z', fisNo: 'F-OLD-0', type: 'Giriş', productCode: 'PP002540', productName: 'TİNER', quantity: 100, location: 'Depo', personel: 'Veli', resultingQty: 100 },
  ];

  const tx3 = getReconciledLastTransactions(cardA, ledger, legacy, 3);
  assert.equal(tx3.length, 3);
  assert.deepEqual(tx3.map(t => t.reference), ['FS-2026-00010', 'FS-2026-00009', 'F-OLD-1']);
  assert.equal(tx3[0].quantityDelta, 20);
  assert.equal(tx3[1].quantityDelta, -5);
  assert.equal(getRecentMovementsForProduct(cardA, legacy, 3).length, 3);
});

test('buildAtomicQuickReceiptOps generates full atomic commit (receipt, stok, stockItem, ledger, movement, event, outbox) & guards available stock', () => {
  const liveParts = new Map<string, StokKarti>([['stk-a', cardA], ['stk-arch', cardArchived]]);
  const liveSi = new Map<string, StockItem>([['si_stk-a_loc1', { id: 'si_stk-a_loc1', partId: 'stk-a', productCode: 'PP002540', productName: 'TİNER', warehouseId: 'wh1', locationId: 'loc1', quantity: 12, reservedQty: 4, status: 'OK', barcode: 'INV-1', unitCost: 0, updatedAt: '2026-12-15T00:00:00Z' }]]);
  const built = buildAtomicQuickReceiptOps({
    receiptId: 'rc_1', receiptNumber: formatAisrpReceiptNumber(2026, 7), type: 'Giriş',
    drafts: [{ partId: 'stk-a', quantity: 8 }], description: 'Kamera giriş', idempotencyKey: 'idem_1',
    nowIso: '2026-12-15T12:30:00Z', actor: 'Operatör', allowNegativeStock: false, barcodePrefix: 'INV',
    defaultWarehouseId: 'wh1', defaultLocationId: 'loc1', liveParts, liveStockItems: liveSi, existingLedger: [],
  });
  assert.equal(built.receipt.receiptNumber, 'FS-2026-00007');
  assert.equal(built.updatedParts[0].initialQty, 20);
  const cols = new Set(built.ops.map(o => o.colName));
  for (const required of ['stockReceipts', 'stoklar', 'stockItems', 'inventoryLedger', 'stokHareketleri', 'inventoryEvents', 'integrationOutbox']) {
    assert.ok(cols.has(required as never), `Missing atomic collection write: ${required}`);
  }

  // Issuing 10 when total=12, reserved=4 (available=8) MUST throw under allowNegativeStock=false
  assert.throws(() => buildAtomicQuickReceiptOps({
    receiptId: 'rc_2', receiptNumber: 'FS-2026-00008', type: 'Çıkış',
    drafts: [{ partId: 'stk-a', quantity: 10 }], description: 'Aşım', idempotencyKey: 'idem_2',
    nowIso: '2026-12-15T12:31:00Z', actor: 'Operatör', allowNegativeStock: false, barcodePrefix: 'INV',
    defaultWarehouseId: 'wh1', defaultLocationId: 'loc1', liveParts, liveStockItems: liveSi, existingLedger: [],
  }), /yetersiz kullanılabilir stok/i);

  // Archived product MUST throw
  assert.throws(() => buildAtomicQuickReceiptOps({
    receiptId: 'rc_3', receiptNumber: 'FS-2026-00009', type: 'Giriş',
    drafts: [{ partId: 'stk-arch', quantity: 1 }], description: 'Arşiv', idempotencyKey: 'idem_3',
    nowIso: '2026-12-15T12:32:00Z', actor: 'Operatör', allowNegativeStock: false, barcodePrefix: 'INV',
    defaultWarehouseId: 'wh1', defaultLocationId: 'loc1', liveParts, liveStockItems: liveSi, existingLedger: [],
  }), /arşivlenmiş/i);

  assert.equal(buildQuickScanMovement(cardA, 'Çıkış', 99).ok, false);
  assert.equal(buildQuickCardEditPlan(cardA, { initialQty: 15 }).movement?.type, 'Düzeltme');
});

test('Central ScanLifecycleState, atomic attemptId stale rejection & anti-clone helpers', () => {
  let snap = createLockMachine(1, 'SCANNING');
  assert.equal(canStartRecognitionAttempt(snap), true);
  const started = beginRecognitionAttempt(snap);
  snap = started.snapshot;
  assert.equal(isAttemptCurrent(snap, started.attemptId, 1), true);

  // Entering REVIEW_REQUIRED halts new attempts
  snap = transitionLifecycle(snap, 'REVIEW_REQUIRED', true);
  assert.equal(canStartRecognitionAttempt(snap), false);
  assert.equal(isAttemptCurrent(snap, started.attemptId, 1), false);

  // Locking single result halts attempts & stops all running HUD indicators
  const locked = transitionToLocked(snap, cardA, 'auto', 'barcode', 'ev-1').snapshot;
  assert.equal(locked.lifecycle, 'SINGLE_RESULT_OPEN');
  assert.equal(canStartRecognitionAttempt(locked), false);
  const stages = buildLivePipelineStages({
    cameraActive: true, isBlurry: false, isObserving: true,
    obs: { barcodeValue: '8690000000012', layoutDetected: true, passUsed: 'barcode_only', timestampMs: 1 },
    match: { tier: 'high', outcome: 'EXACT_MATCH', matchedStage: 'barcode', skippedStages: ['stock_code', 'product_name'], selected: cardA, candidates: [], autoSelectAllowed: true, hasConflict: false, extractedCode: null, extractedName: null, validBarcode: '8690000000012', explanation: 'OK' },
    sessionMode: 'single', lockState: locked, scanPaused: true,
  });
  assert.equal(stages.some(s => s.state === 'running'), false);

  // Unlock increments epoch and returns cleanly to SCANNING
  const unlocked = unlockLockMachine(locked, 'SCANNING');
  assert.equal(unlocked.sessionEpoch, 2);
  assert.equal(canStartRecognitionAttempt(unlocked), true);

  const r1 = addUniqueMultiScanItem([], cardA, 'barcode');
  assert.equal(addUniqueMultiScanItem(r1.items, cardA, 'code').isClone, true);
  assert.equal(removeMultiScanItem(r1.items, cardA.id).length, 0);
});
