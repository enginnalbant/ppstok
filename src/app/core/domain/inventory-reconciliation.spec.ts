import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { InventoryLedgerEntry, StockItem } from '../../models';
import { reconcileInventoryLedgerWithBalances } from './inventory-ledger-balance.utils';

describe('Wave 2 — Inventory Ledger vs StockItems Reconciliation', () => {
  it('reports balanced when ledger net delta matches stockItems quantity', () => {
    const ledger: InventoryLedgerEntry[] = [
      {
        id: 'l1', partId: 'p1', productCode: 'PP001', productName: 'Sac',
        movementType: 'RECEIVE', quantityDelta: 50, previousQty: 0, newQty: 50,
        unit: 'Ad', targetWarehouseId: 'wh1', targetLocationId: 'loc1',
        actor: 'u1', timestamp: '2026-12-21T10:00:00Z'
      },
      {
        id: 'l2', partId: 'p1', productCode: 'PP001', productName: 'Sac',
        movementType: 'ISSUE', quantityDelta: -15, previousQty: 50, newQty: 35,
        unit: 'Ad', targetWarehouseId: 'wh1', targetLocationId: 'loc1',
        actor: 'u1', timestamp: '2026-12-21T11:00:00Z'
      }
    ];
    const items: StockItem[] = [
      {
        id: 'si1', partId: 'p1', productCode: 'PP001', productName: 'Sac',
        warehouseId: 'wh1', locationId: 'loc1', quantity: 35, unit: 'Ad',
        status: 'OK', updatedAt: '2026-12-21T11:00:00Z'
      }
    ];

    const report = reconcileInventoryLedgerWithBalances(ledger, items);
    assert.equal(report.isBalanced, true);
    assert.equal(report.mismatchCount, 0);
  });

  it('detects drift without mutating inputs', () => {
    const ledger: InventoryLedgerEntry[] = [
      {
        id: 'l1', partId: 'p1', productCode: 'PP001', productName: 'Sac',
        movementType: 'RECEIVE', quantityDelta: 50, previousQty: 0, newQty: 50,
        unit: 'Ad', targetWarehouseId: 'wh1', targetLocationId: 'loc1',
        actor: 'u1', timestamp: '2026-12-21T10:00:00Z'
      }
    ];
    const items: StockItem[] = [
      {
        id: 'si1', partId: 'p1', productCode: 'PP001', productName: 'Sac',
        warehouseId: 'wh1', locationId: 'loc1', quantity: 42, unit: 'Ad',
        status: 'OK', updatedAt: '2026-12-21T11:00:00Z'
      }
    ];

    const report = reconcileInventoryLedgerWithBalances(ledger, items);
    assert.equal(report.isBalanced, false);
    assert.equal(report.mismatchCount, 1);
    assert.equal(report.mismatches[0].delta, -8);
    assert.equal(report.mismatches[0].lastLedgerEntryId, 'l1');
  });
});
