import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInventoryReconciliationReport,
  summarizeReconciliationReport
} from '../inventory-reconciliation.utils';
import {
  InMemoryAtomicStockStore,
  TEST_NOW_ISO,
  TEST_SCOPE_ID,
  makeSyntheticPart,
  makeSyntheticStockItem
} from './stock-command-harness.utils';

describe('C2 Read-Only Inventory Reconciliation Report', () => {
  it('reports zero findings across a full receive-reserve-transfer-issue-adjust-return lifecycle without mutating inputs', () => {
    const p1 = makeSyntheticPart('p1', 'KUMAS-01', 0);
    const store = new InMemoryAtomicStockStore([p1], []);

    store.receive({
      receiptId: 'r1', receiptNumber: 'STK-HRK-2026-0001', idempotencyKey: 'rec:1',
      actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO, sourceKind: 'FREE_RECEIPT',
      lines: [{ partId: 'p1', productCode: 'KUMAS-01', quantity: 50, unit: 'Kg', warehouseId: 'wh_main', locationId: 'loc_a1', unitCost: 20, currency: 'TRY' }]
    });
    store.lifecycle({
      kind: 'RESERVE', receiptId: 'r2', receiptNumber: 'STK-RZ-2026-0001', idempotencyKey: 'rec:2',
      actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'KUMAS-01', quantity: 10, unit: 'Kg', warehouseId: 'wh_main', locationId: 'loc_a1' }]
    });
    store.lifecycle({
      kind: 'TRANSFER', receiptId: 'r3', receiptNumber: 'STK-TR-2026-0001', idempotencyKey: 'rec:3',
      actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'KUMAS-01', quantity: 15, unit: 'Kg', warehouseId: 'wh_main', locationId: 'loc_a1', targetWarehouseId: 'wh_sub', targetLocationId: 'loc_b1' }]
    });
    store.lifecycle({
      kind: 'ISSUE', receiptId: 'r4', receiptNumber: 'STK-CK-2026-0001', idempotencyKey: 'rec:4',
      actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'KUMAS-01', quantity: 5, unit: 'Kg', warehouseId: 'wh_sub', locationId: 'loc_b1' }]
    });
    store.lifecycle({
      kind: 'ADJUST', receiptId: 'r5', receiptNumber: 'STK-SYM-2026-0001', idempotencyKey: 'rec:5',
      actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'KUMAS-01', quantity: 2, countedQty: 12, unit: 'Kg', warehouseId: 'wh_sub', locationId: 'loc_b1' }]
    });
    store.lifecycle({
      kind: 'RETURN', receiptId: 'r6', receiptNumber: 'STK-IAD-2026-0001', idempotencyKey: 'rec:6',
      actor: 'op@test.local', inventoryScopeId: TEST_SCOPE_ID, nowIso: TEST_NOW_ISO,
      lines: [{ partId: 'p1', productCode: 'KUMAS-01', quantity: 7, unit: 'Kg', warehouseId: 'wh_main', locationId: 'loc_a1', returnDirection: 'SUPPLIER_OUT' }]
    });

    const parts = Array.from(store.parts.values());
    const stockItems = Array.from(store.stockItems.values());
    const ledger = Array.from(store.ledger.values());
    const receipts = Array.from(store.receipts.values());
    const beforeSnapshot = JSON.stringify({ parts, stockItems, ledger, receipts });

    const report = buildInventoryReconciliationReport(parts, stockItems, ledger, receipts);
    const summary = summarizeReconciliationReport(report);

    assert.equal(report.isClean, true);
    assert.equal(report.findingCount, 0);
    assert.equal(summary.isClean, true);
    assert.equal(store.parts.get('p1')?.initialQty, 40);
    assert.equal(JSON.stringify({ parts, stockItems, ledger, receipts }), beforeSnapshot);
  });

  it('detects location mismatch, ledger mismatch, broken receipt-ledger link, and reservation anomalies read-only', () => {
    const p1 = makeSyntheticPart('p1', 'SKU-1', 100);
    const pDup = makeSyntheticPart('p2', 'SKU-1', -4);
    const si1 = makeSyntheticStockItem(p1, 'wh_main', 'loc_a1', 80, 90);
    const siOrphan = makeSyntheticStockItem(makeSyntheticPart('ghost', 'GHOST', 5), 'wh_main', 'loc_z1', 5, 0);

    const ledger = [
      {
        id: 'led_1', transactionId: 'tx1', idempotencyKey: 'k1', operationType: 'RECEIVE' as const,
        partId: 'p1', productCode: 'SKU-1', quantityDelta: 95, previousQty: 0, resultingQty: 95,
        timestamp: TEST_NOW_ISO, actor: 'op@test.local'
      }
    ];
    const receipts = [
      {
        id: 'rcpt_1', receiptNumber: 'STK-HRK-1', movementType: 'Giriş', transactionDate: TEST_NOW_ISO,
        status: 'COMPLETED', itemCount: 1, totalQuantity: 10, createdAt: TEST_NOW_ISO, createdBy: 'op@test.local',
        lines: [{ id: 'rl_1', partId: 'p1', productCode: 'SKU-1', productName: 'Test', quantity: 10, ledgerEntryId: 'led_missing' }]
      }
    ];

    const report = buildInventoryReconciliationReport([p1, pDup], [si1, siOrphan], ledger, receipts);
    const summary = summarizeReconciliationReport(report);

    assert.equal(report.isClean, false);
    assert.equal(summary.byRootCause['part_vs_location_balance_mismatch'], 1);
    assert.equal(summary.byRootCause['ledger_vs_part_balance_mismatch'], 1);
    assert.equal(summary.byRootCause['receipt_ledger_mismatch'], 1);
    assert.equal(summary.byRootCause['inconsistent_reservation_total'], 1);
    assert.equal(summary.byRootCause['orphaned_stock_item'], 1);
    assert.equal(summary.byRootCause['negative_historical_balance'], 1);
    assert.equal(summary.byRootCause['duplicate_product_code'], 1);
    // Read-only guarantee: original mutated values untouched
    assert.equal(p1.initialQty, 100);
    assert.equal(pDup.initialQty, -4);
  });
});
