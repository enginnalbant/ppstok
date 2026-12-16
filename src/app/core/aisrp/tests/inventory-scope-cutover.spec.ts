import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertWritableInActiveScope,
  buildFreshActivePartId,
  DEFAULT_ACTIVE_INVENTORY_SCOPE_ID,
  filterActiveInventoryScope,
  isInActiveInventoryScope,
  resolveActiveInventoryScopeId,
} from '../../domain/inventory-scope.utils';
import { buildAtomicQuickReceiptOps } from '../sessions/atomic-quick-receipt.utils';
import type { InventoryLedgerEntry, StockItem, StokHareketi, StokKarti } from '../../../models';

function makeLegacyPart(): StokKarti {
  return {
    id: 'st_legacy_pp002540',
    productCode: 'PP002540',
    productName: 'REFORMER KİLİTLİ YAY',
    barcode: '8690000002540',
    unit: 'Adet',
    safetyStock: 5,
    initialQty: 100,
    purchasePrice: 10,
    sellingPrice: 25,
    category: 'Yedek Parça',
  };
}

function makeLegacyMovement(): StokHareketi {
  return {
    id: 'sh_legacy_001',
    date: '2026-11-10',
    fisNo: 'FS-2026-00001',
    type: 'Giriş',
    productCode: 'PP002540',
    productName: 'REFORMER KİLİTLİ YAY',
    quantity: 100,
    location: 'loc_main',
    personel: 'Legacy Operator',
    notes: 'Historical opening balance',
    direction: 'IN',
    previousQty: 0,
    resultingQty: 100,
  };
}

test('Phase 5.1: Immediately after cutover active inventory is empty and legacy records are untouched', () => {
  const scopeId = resolveActiveInventoryScopeId([]);
  assert.equal(scopeId, DEFAULT_ACTIVE_INVENTORY_SCOPE_ID);

  const legacyPart = makeLegacyPart();
  const legacyMovement = makeLegacyMovement();
  const legacyPartBefore = structuredClone(legacyPart);
  const legacyMovementBefore = structuredClone(legacyMovement);

  const allParts: StokKarti[] = [legacyPart];
  const allMovements: StokHareketi[] = [legacyMovement];

  const activeParts = filterActiveInventoryScope(allParts, scopeId);
  const activeMovements = filterActiveInventoryScope(allMovements, scopeId);

  assert.equal(activeParts.length, 0);
  assert.equal(activeMovements.length, 0);
  assert.equal(activeParts.reduce((s, p) => s + p.initialQty, 0), 0);
  assert.equal(activeParts.reduce((s, p) => s + p.initialQty * (p.purchasePrice ?? 0), 0), 0);
  assert.equal(isInActiveInventoryScope(legacyPart, scopeId), false);
  assert.deepEqual(legacyPart, legacyPartBefore);
  assert.deepEqual(legacyMovement, legacyMovementBefore);
});

test('Phase 5.2: Reusing legacy code PP002540 (100@10) with fresh receipt (3@20) yields active qty=3, value=60, legacy byte-for-byte unchanged', () => {
  const scopeId = DEFAULT_ACTIVE_INVENTORY_SCOPE_ID;
  const legacyPart = makeLegacyPart();
  const legacyMovement = makeLegacyMovement();
  const legacyPartSnapshot = structuredClone(legacyPart);
  const legacyMovementSnapshot = structuredClone(legacyMovement);

  // Fresh active part gets a distinct document ID so legacy doc is never overwritten
  const freshPartId = buildFreshActivePartId(scopeId, 'PP002540', 'intake1');
  assert.notEqual(freshPartId, legacyPart.id);

  const freshDraftPart: StokKarti = {
    id: freshPartId,
    productCode: 'PP002540',
    productName: 'REFORMER KİLİTLİ YAY',
    barcode: '8690000002540',
    unit: 'Adet',
    safetyStock: 5,
    initialQty: 0,
    purchasePrice: 20,
    catalogOnly: false,
    enteredViaCamera: true,
    inventoryScopeId: scopeId,
  };

  const built = buildAtomicQuickReceiptOps({
    receiptId: 'rcp_fresh_001',
    receiptNumber: 'FS-2026-00001',
    type: 'Giriş',
    drafts: [{ partId: freshPartId, quantity: 3, unitCost: 20 }],
    description: 'Camera-first fresh intake',
    idempotencyKey: 'idem_fresh_001',
    nowIso: '2026-12-16T08:00:00.000Z',
    actor: 'Camera Operator',
    allowNegativeStock: false,
    barcodePrefix: 'INV',
    defaultWarehouseId: 'wh_main',
    defaultLocationId: 'loc_main',
    inventoryScopeId: scopeId,
    liveParts: new Map([[freshPartId, freshDraftPart]]),
    liveStockItems: new Map(),
    existingLedger: [],
  });

  const savedActivePart = built.updatedParts[0];
  assert.equal(savedActivePart.id, freshPartId);
  assert.equal(savedActivePart.inventoryScopeId, scopeId);
  assert.equal(savedActivePart.initialQty, 3);
  assert.equal(savedActivePart.purchasePrice, 20);
  assert.equal(built.receipt.inventoryScopeId, scopeId);

  const combinedParts = [legacyPart, savedActivePart];
  const activeParts = filterActiveInventoryScope(combinedParts, scopeId);

  assert.equal(activeParts.length, 1);
  assert.equal(activeParts[0].initialQty, 3);
  assert.equal(activeParts[0].initialQty * (activeParts[0].purchasePrice ?? 0), 60);

  // Legacy records remain byte-for-byte identical
  assert.deepEqual(legacyPart, legacyPartSnapshot);
  assert.deepEqual(legacyMovement, legacyMovementSnapshot);
});

test('Phase 5.3: Operational writes targeting legacy stock rows are rejected', () => {
  const scopeId = DEFAULT_ACTIVE_INVENTORY_SCOPE_ID;
  const legacyPart = makeLegacyPart();

  assert.throws(
    () => assertWritableInActiveScope(legacyPart, scopeId, legacyPart.productCode),
    /aktif stok kapsamına ait değil/i
  );

  assert.throws(
    () =>
      buildAtomicQuickReceiptOps({
        receiptId: 'rcp_blocked_001',
        receiptNumber: 'FS-2026-00002',
        type: 'Giriş',
        drafts: [{ partId: legacyPart.id, quantity: 2, unitCost: 20 }],
        description: 'Attempt to mutate legacy row',
        idempotencyKey: 'idem_blocked_001',
        nowIso: '2026-12-16T08:05:00.000Z',
        actor: 'Camera Operator',
        allowNegativeStock: false,
        barcodePrefix: 'INV',
        defaultWarehouseId: 'wh_main',
        defaultLocationId: 'loc_main',
        inventoryScopeId: scopeId,
        liveParts: new Map([[legacyPart.id, legacyPart]]),
        liveStockItems: new Map(),
        existingLedger: [],
      }),
    /aktif stok kapsamına ait değil/i
  );
});

test('Phase 5.4: Repeat receipt on already-active code increments quantity (3 -> 5) and blocks duplicate idempotency keys', () => {
  const scopeId = DEFAULT_ACTIVE_INVENTORY_SCOPE_ID;
  const activePartId = buildFreshActivePartId(scopeId, 'PP002540', 'intake1');
  const activePart: StokKarti = {
    id: activePartId,
    productCode: 'PP002540',
    productName: 'REFORMER KİLİTLİ YAY',
    unit: 'Adet',
    safetyStock: 5,
    initialQty: 3,
    purchasePrice: 20,
    inventoryScopeId: scopeId,
  };
  const activeStockItem: StockItem = {
    id: `si_${activePartId}_loc_main`,
    partId: activePartId,
    productCode: 'PP002540',
    productName: 'REFORMER KİLİTLİ YAY',
    warehouseId: 'wh_main',
    locationId: 'loc_main',
    quantity: 3,
    reservedQty: 0,
    status: 'ATTENTION',
    barcode: '8690000002540',
    unitCost: 20,
    updatedAt: '2026-12-16T08:00:00.000Z',
    inventoryScopeId: scopeId,
  };

  const second = buildAtomicQuickReceiptOps({
    receiptId: 'rcp_fresh_002',
    receiptNumber: 'FS-2026-00002',
    type: 'Giriş',
    drafts: [{ partId: activePartId, quantity: 2, unitCost: 20 }],
    description: 'Second scan receipt',
    idempotencyKey: 'idem_fresh_002',
    nowIso: '2026-12-16T08:10:00.000Z',
    actor: 'Camera Operator',
    allowNegativeStock: false,
    barcodePrefix: 'INV',
    defaultWarehouseId: 'wh_main',
    defaultLocationId: 'loc_main',
    inventoryScopeId: scopeId,
    liveParts: new Map([[activePartId, activePart]]),
    liveStockItems: new Map([[activeStockItem.id, activeStockItem]]),
    existingLedger: [],
  });

  assert.equal(second.updatedParts[0].initialQty, 5);
  assert.equal(second.updatedParts[0].id, activePartId);

  const existingLedger: InventoryLedgerEntry[] = [
    {
      id: 'led_rcp_fresh_002_1',
      transactionId: 'rcp_fresh_002-L1',
      idempotencyKey: `idem_fresh_002:L0:${activePartId}`,
      operationType: 'RECEIVE',
      partId: activePartId,
      productCode: 'PP002540',
      productName: 'REFORMER KİLİTLİ YAY',
      quantityDelta: 2,
      previousQty: 3,
      resultingQty: 5,
      sourceLocationId: null,
      destinationLocationId: 'loc_main',
      timestamp: '2026-12-16T08:10:00.000Z',
      actor: 'Camera Operator',
      documentRef: 'FS-2026-00002',
      reason: 'Second scan receipt',
      inventoryScopeId: scopeId,
    },
  ];

  assert.throws(
    () =>
      buildAtomicQuickReceiptOps({
        receiptId: 'rcp_fresh_002_retry',
        receiptNumber: 'FS-2026-00002',
        type: 'Giriş',
        drafts: [{ partId: activePartId, quantity: 2, unitCost: 20 }],
        description: 'Duplicate retry',
        idempotencyKey: 'idem_fresh_002',
        nowIso: '2026-12-16T08:10:05.000Z',
        actor: 'Camera Operator',
        allowNegativeStock: false,
        barcodePrefix: 'INV',
        defaultWarehouseId: 'wh_main',
        defaultLocationId: 'loc_main',
        inventoryScopeId: scopeId,
        liveParts: new Map([[activePartId, activePart]]),
        liveStockItems: new Map([[activeStockItem.id, activeStockItem]]),
        existingLedger,
      }),
    /Yinelenen işlem engellendi/i
  );
});

test('Phase 5.5: Backdated active-scope entries stay included while post-cutover legacy entries stay excluded', () => {
  const scopeId = DEFAULT_ACTIVE_INVENTORY_SCOPE_ID;
  const backdatedActive: StokHareketi = {
    ...makeLegacyMovement(),
    id: 'sh_active_backdated',
    date: '2026-01-01',
    inventoryScopeId: scopeId,
  };
  const postCutoverLegacy: StokHareketi = {
    ...makeLegacyMovement(),
    id: 'sh_legacy_future_ts',
    date: '2026-12-31',
    inventoryScopeId: undefined,
  };

  const scoped = filterActiveInventoryScope([backdatedActive, postCutoverLegacy], scopeId);
  assert.deepEqual(scoped.map(m => m.id), ['sh_active_backdated']);
});
