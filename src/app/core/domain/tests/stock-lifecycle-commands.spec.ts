import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../domain-errors.utils';
import {
  InMemoryAtomicStockStore,
  TEST_NOW_ISO,
  TEST_SCOPE_ID,
  makeSyntheticPart,
  makeSyntheticStockItem
} from './stock-command-harness.utils';

describe('C2 Stock Lifecycle Commands (Issue, Reserve, Release, Transfer, Adjust, Return)', () => {
  it('enforces reservation availability, parallel issue VERSION_CONFLICT, and release bounds', () => {
    const p1 = makeSyntheticPart('p1', 'BORU-10', 10);
    const si1 = makeSyntheticStockItem(p1, 'wh_main', 'loc_a1', 10, 0);
    const store = new InMemoryAtomicStockStore([p1], [si1]);

    const resv = store.lifecycle({
      kind: 'RESERVE', receiptId: 'r_res_1', receiptNumber: 'STK-RZ-2026-0001',
      idempotencyKey: 'idem:res:1', actor: 'operator@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'BORU-10', quantity: 4, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
    });
    assert.equal(resv.status, 'APPLIED');
    assert.equal(store.parts.get('p1')?.initialQty, 10);
    assert.equal(store.stockItems.get('si_p1_loc_a1')?.reservedQty, 4);
    assert.equal(resv.outboxEvents[0].eventType, 'StockReserved');

    assert.throws(
      () => store.lifecycle({
        kind: 'ISSUE', receiptId: 'r_iss_bad', receiptNumber: 'STK-CK-2026-0001',
        idempotencyKey: 'idem:iss:bad', actor: 'operator@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
        lines: [{ partId: 'p1', productCode: 'BORU-10', quantity: 7, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
      }),
      (e: unknown) => e instanceof DomainError && e.code === 'INSUFFICIENT_STOCK'
    );

    const verAfterReserve = Number(store.parts.get('p1')?.version ?? 0);
    const iss = store.lifecycle({
      kind: 'ISSUE', receiptId: 'r_iss_1', receiptNumber: 'STK-CK-2026-0002',
      idempotencyKey: 'idem:iss:1', actor: 'operator@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      expectedPartVersions: { p1: verAfterReserve },
      lines: [{ partId: 'p1', productCode: 'BORU-10', quantity: 6, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
    });
    assert.equal(iss.receipt.movementType, 'Çıkış');
    assert.equal(store.parts.get('p1')?.initialQty, 4);
    assert.equal(store.stockItems.get('si_p1_loc_a1')?.quantity, 4);
    assert.equal(iss.outboxEvents[0].eventType, 'StockIssued');

    // Parallel worker holding stale version must fail with VERSION_CONFLICT
    assert.throws(
      () => store.lifecycle({
        kind: 'ISSUE', receiptId: 'r_iss_stale', receiptNumber: 'STK-CK-2026-0003',
        idempotencyKey: 'idem:iss:stale', actor: 'worker2@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
        expectedPartVersions: { p1: verAfterReserve },
        lines: [{ partId: 'p1', productCode: 'BORU-10', quantity: 1, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
      }),
      (e: unknown) => e instanceof DomainError && e.code === 'VERSION_CONFLICT'
    );

    assert.throws(
      () => store.lifecycle({
        kind: 'RELEASE_RESERVE', receiptId: 'r_rel_bad', receiptNumber: 'STK-RZ-2026-0002',
        idempotencyKey: 'idem:rel:bad', actor: 'operator@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
        lines: [{ partId: 'p1', productCode: 'BORU-10', quantity: 5, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
      }),
      (e: unknown) => e instanceof DomainError && e.code === 'VALIDATION_ERROR'
    );

    const rel = store.lifecycle({
      kind: 'RELEASE_RESERVE', receiptId: 'r_rel_1', receiptNumber: 'STK-RZ-2026-0003',
      idempotencyKey: 'idem:rel:1', actor: 'operator@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'BORU-10', quantity: 4, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
    });
    assert.equal(rel.outboxEvents[0].eventType, 'StockReleased');
    assert.equal(store.stockItems.get('si_p1_loc_a1')?.reservedQty, 0);
  });

  it('transfers across locations preserving total part stock and rejects invalid/same-location transfers', () => {
    const p1 = makeSyntheticPart('p1', 'VIDA-M8', 20);
    const si1 = makeSyntheticStockItem(p1, 'wh_main', 'loc_a1', 20, 5);
    const store = new InMemoryAtomicStockStore([p1], [si1]);

    assert.throws(
      () => store.lifecycle({
        kind: 'TRANSFER', receiptId: 'r_tr_same', receiptNumber: 'STK-TR-1',
        idempotencyKey: 'idem:tr:same', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
        lines: [{ partId: 'p1', productCode: 'VIDA-M8', quantity: 5, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1', targetWarehouseId: 'wh_main', targetLocationId: 'loc_a1' }]
      }),
      (e: unknown) => e instanceof DomainError && e.code === 'VALIDATION_ERROR'
    );

    const tr = store.lifecycle({
      kind: 'TRANSFER', receiptId: 'r_tr_1', receiptNumber: 'STK-TR-2',
      idempotencyKey: 'idem:tr:1', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'VIDA-M8', quantity: 10, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1', targetWarehouseId: 'wh_sub', targetLocationId: 'loc_b2' }]
    });
    assert.equal(tr.receipt.movementType, 'Transfer');
    assert.equal(tr.outboxEvents[0].eventType, 'StockTransferred');
    assert.equal(store.parts.get('p1')?.initialQty, 20);
    assert.equal(store.stockItems.get('si_p1_loc_a1')?.quantity, 10);
    assert.equal(store.stockItems.get('si_p1_loc_b2')?.quantity, 10);
  });

  it('handles count adjustments, supplier/customer returns, idempotency, partial-write rollback, and write budget', () => {
    const p1 = makeSyntheticPart('p1', 'PROF-40', 12);
    const si1 = makeSyntheticStockItem(p1, 'wh_main', 'loc_a1', 12, 3);
    const store = new InMemoryAtomicStockStore([p1], [si1]);

    // Cannot adjust below active reserved qty (3)
    assert.throws(
      () => store.lifecycle({
        kind: 'ADJUST', receiptId: 'r_adj_bad', receiptNumber: 'STK-SYM-1',
        idempotencyKey: 'idem:adj:bad', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
        lines: [{ partId: 'p1', productCode: 'PROF-40', quantity: 10, countedQty: 2, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
      }),
      (e: unknown) => e instanceof DomainError && e.code === 'INSUFFICIENT_STOCK'
    );

    const adj = store.lifecycle({
      kind: 'ADJUST', receiptId: 'r_adj_1', receiptNumber: 'STK-SYM-2',
      idempotencyKey: 'idem:adj:1', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'PROF-40', quantity: 3, countedQty: 15, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
    });
    assert.equal(adj.ledgerEntries[0].quantityDelta, 3);
    assert.equal(store.parts.get('p1')?.initialQty, 15);
    assert.equal(adj.outboxEvents[0].eventType, 'StockAdjusted');

    // Idempotent replay vs conflict
    const replay = store.lifecycle({
      kind: 'ADJUST', receiptId: 'r_adj_1_retry', receiptNumber: 'STK-SYM-2B',
      idempotencyKey: 'idem:adj:1', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'PROF-40', quantity: 3, countedQty: 15, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
    });
    assert.equal(replay.status, 'IDEMPOTENT_REPLAY');
    assert.equal(replay.writeOps.length, 0);

    assert.throws(
      () => store.lifecycle({
        kind: 'ADJUST', receiptId: 'r_adj_conflict', receiptNumber: 'STK-SYM-2C',
        idempotencyKey: 'idem:adj:1', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
        lines: [{ partId: 'p1', productCode: 'PROF-40', quantity: 4, countedQty: 16, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
      }),
      (e: unknown) => e instanceof DomainError && e.code === 'IDEMPOTENCY_CONFLICT'
    );

    // Supplier return out + Customer return in
    const retOut = store.lifecycle({
      kind: 'RETURN', receiptId: 'r_ret_out', receiptNumber: 'STK-IAD-1',
      idempotencyKey: 'idem:ret:out', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'PROF-40', quantity: 5, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1', returnDirection: 'SUPPLIER_OUT' }]
    });
    assert.equal(retOut.receipt.movementType, 'İade');
    assert.equal(retOut.outboxEvents[0].eventType, 'StockIssued');
    assert.equal(store.parts.get('p1')?.initialQty, 10);

    const retIn = store.lifecycle({
      kind: 'RETURN', receiptId: 'r_ret_in', receiptNumber: 'STK-IAD-2',
      idempotencyKey: 'idem:ret:in', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'PROF-40', quantity: 2, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1', returnDirection: 'CUSTOMER_IN' }]
    });
    assert.equal(retIn.outboxEvents[0].eventType, 'StockReceived');
    assert.equal(store.parts.get('p1')?.initialQty, 12);

    // Partial write failure leaves balances untouched; oversized write budget rejected
    assert.throws(() => store.lifecycle({
      kind: 'ISSUE', receiptId: 'r_partial', receiptNumber: 'STK-CK-P',
      idempotencyKey: 'idem:partial', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'PROF-40', quantity: 2, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
    }, 2), /SIMULATED_PARTIAL_WRITE_FAILURE/);
    assert.equal(store.parts.get('p1')?.initialQty, 12);

    assert.throws(
      () => store.lifecycle({
        kind: 'ISSUE', receiptId: 'r_big', receiptNumber: 'STK-CK-BIG', maxWriteOps: 4,
        idempotencyKey: 'idem:big', actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
        lines: [{ partId: 'p1', productCode: 'PROF-40', quantity: 1, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1' }]
      }),
      (e: unknown) => e instanceof DomainError && e.code === 'TRANSACTION_LIMIT_EXCEEDED'
    );
  });
});
