import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { InventoryLedgerEntry, PartCategory, Siparis, StockItem, StockLocation, StokKarti, Warehouse } from '../../../models';
import { buildCategoryPath, filterProductsUnified, validatePartDeletion } from '../engines/product-engine.utils';
import { computePartStockSummary } from '../engines/stock-engine.utils';
import { planStockTransaction } from '../engines/stock-tx-planner.utils';
import { buildLocationPath, buildLocationTree, computeWarehouseUtilization, getDescendantLocationIds } from '../engines/warehouse-engine.utils';

const samplePart: StokKarti = {
  id: 'p1', productCode: 'ST-101', productName: 'M8 Paslanmaz Civata', unit: 'Adet',
  safetyStock: 20, initialQty: 50, purchasePrice: 12, category: 'Bağlantı Elemanları',
  sku: 'CV-M8-SS', barcode: 'INV-PA-ST-101'
};

const sampleWarehouses: Warehouse[] = [
  { id: 'wh1', code: 'WH-01', name: 'Merkez Depo', totalCapacity: 100, active: true }
];

const sampleLocations: StockLocation[] = [
  { id: 'loc_a', warehouseId: 'wh1', parentId: null, code: 'A', name: 'A Bölgesi', pathString: 'WH-01 / A Bölgesi', locationType: 'zone', capacity: 100 },
  { id: 'loc_a1', warehouseId: 'wh1', parentId: 'loc_a', code: 'A1', name: 'A1 Raf', pathString: 'WH-01 / A Bölgesi / A1 Raf', locationType: 'rack', capacity: 60 },
  { id: 'loc_b1', warehouseId: 'wh1', parentId: null, code: 'B1', name: 'B1 Kabul', pathString: 'WH-01 / B1 Kabul', locationType: 'staging', capacity: 40 }
];

describe('Product & Part Engine', () => {
  it('builds hierarchical category paths and prevents unsafe deletion', () => {
    const cats: PartCategory[] = [
      { id: 'c1', name: 'Hammadde', parentId: null, pathString: 'Hammadde' },
      { id: 'c2', name: 'Metal', parentId: 'c1', pathString: 'Hammadde / Metal' }
    ];
    assert.equal(buildCategoryPath('Alüminyum', 'c2', cats), 'Hammadde / Metal / Alüminyum');

    const blocked = validatePartDeletion(samplePart, [], [], [samplePart]);
    assert.equal(blocked.canDelete, false);
    assert.ok(blocked.reasons[0].includes('aktif fiziksel stok'));

    const cleanPart: StokKarti = { ...samplePart, id: 'p2', initialQty: 0 };
    assert.equal(validatePartDeletion(cleanPart, [], [], [cleanPart]).canDelete, true);
  });

  it('filters products across SKU, barcode, and location paths', () => {
    const items: StockItem[] = [{
      id: 'si1', partId: 'p1', productCode: 'ST-101', productName: samplePart.productName,
      warehouseId: 'wh1', locationId: 'loc_a1', quantity: 50, reservedQty: 0, status: 'OK', updatedAt: '2026-04-01'
    }];
    const locMap = new Map([['loc_a1', 'WH-01 / A Bölgesi / A1 Raf']]);
    assert.equal(filterProductsUnified([samplePart], { query: 'CV-M8-SS' }, [], items, locMap).length, 1);
    assert.equal(filterProductsUnified([samplePart], { query: 'A1 Raf' }, [], items, locMap).length, 1);
    assert.equal(filterProductsUnified([samplePart], { query: 'OLMAYAN' }, [], items, locMap).length, 0);
  });
});

describe('Stock Engine & Transactional Integrity', () => {
  const strictSettings = { allowNegativeStock: false, barcodePrefix: 'INV-' };

  it('executes RECEIVE, ISSUE, TRANSFER with atomic ledger, events, and threshold alert', () => {
    const rx = planStockTransaction({
      operationType: 'RECEIVE', part: samplePart, quantity: 30, destinationLocationId: 'loc_a1',
      warehouseId: 'wh1', actor: 'Test', idempotencyKey: 'k-rx-1', nowIso: '2026-04-10T10:00:00Z'
    }, [], [], strictSettings);
    assert.equal(rx.ok, true);
    assert.equal(rx.updatedPart?.initialQty, 80);
    assert.equal(rx.ledgerEntries[0].previousQty, 50);
    assert.equal(rx.ledgerEntries[0].resultingQty, 80);

    // Issue below safety stock triggers StockThresholdReached event
    const issue = planStockTransaction({
      operationType: 'ISSUE', part: rx.updatedPart!, quantity: 65, sourceLocationId: 'loc_a1',
      warehouseId: 'wh1', actor: 'Test', idempotencyKey: 'k-is-1', nowIso: '2026-04-10T11:00:00Z'
    }, rx.upsertedStockItems, rx.ledgerEntries, strictSettings);
    assert.equal(issue.ok, true);
    assert.equal(issue.updatedPart?.initialQty, 15);
    assert.ok(issue.events.some(e => e.type === 'StockThresholdReached'));

    // Transfer between locations preserves total quantity and updates both stockItems
    const tr = planStockTransaction({
      operationType: 'TRANSFER', part: issue.updatedPart!, quantity: 10,
      sourceLocationId: 'loc_a1', destinationLocationId: 'loc_b1', warehouseId: 'wh1',
      actor: 'Test', idempotencyKey: 'k-tr-1', nowIso: '2026-04-10T12:00:00Z'
    }, issue.upsertedStockItems, issue.ledgerEntries, strictSettings);
    assert.equal(tr.ok, true);
    assert.equal(tr.updatedPart?.initialQty, 15);
    assert.equal(tr.upsertedStockItems.length, 2);
    assert.equal(tr.upsertedStockItems[0].quantity, 5);
    assert.equal(tr.upsertedStockItems[1].quantity, 10);
  });

  it('blocks negative stock and duplicate idempotency keys', () => {
    const overIssue = planStockTransaction({
      operationType: 'ISSUE', part: samplePart, quantity: 99, sourceLocationId: 'loc_a1',
      warehouseId: 'wh1', actor: 'Test', idempotencyKey: 'k-neg'
    }, [], [], strictSettings);
    assert.equal(overIssue.ok, false);
    assert.ok(overIssue.error?.includes('Negatif stok engeli'));

    const existingLedger: InventoryLedgerEntry[] = [{
      id: 'l1', transactionId: 'TX1', idempotencyKey: 'dup-key', operationType: 'RECEIVE',
      partId: 'p1', productCode: 'ST-101', productName: 'Civata', quantityDelta: 5,
      previousQty: 50, resultingQty: 55, timestamp: '2026-04-10T10:00:00Z', actor: 'Test'
    }];
    const dup = planStockTransaction({
      operationType: 'RECEIVE', part: samplePart, quantity: 5, destinationLocationId: 'loc_a1',
      warehouseId: 'wh1', actor: 'Test', idempotencyKey: 'dup-key'
    }, [], existingLedger, strictSettings);
    assert.equal(dup.ok, false);
    assert.ok(dup.error?.includes('Yinelenen işlem'));
  });

  it('calculates on-hand, reserved, available, and incoming quantities accurately', () => {
    const items: StockItem[] = [{
      id: 'si1', partId: 'p1', productCode: 'ST-101', productName: samplePart.productName,
      warehouseId: 'wh1', locationId: 'loc_a1', quantity: 40, reservedQty: 10, status: 'OK', updatedAt: '2026-04-01'
    }];
    const orders: Siparis[] = [{
      id: 'o1', cariId: 'c1', date: '2026-04-01', orderNo: 'PO-1', vadeDays: 30, currency: '₺',
      items: [{ id: 'i1', productCode: 'ST-101', productName: samplePart.productName, quantity: 100, price: 12, vatRate: 20, deliveries: [{ id: 'd1', date: '2026-04-05', quantity: 25 }] }]
    }];
    const sum = computePartStockSummary(samplePart, items, orders);
    assert.equal(sum.onHand, 40);
    assert.equal(sum.reserved, 10);
    assert.equal(sum.available, 30);
    assert.equal(sum.incoming, 75);
    assert.equal(sum.totalValue, 480);
  });
});

describe('Warehouse Hierarchy & Utilization Engine', () => {
  it('builds nested location tree, descendants, and flags high warehouse utilization', () => {
    const path = buildLocationPath('WH-01', 'Raf 2', 'loc_a', sampleLocations);
    assert.equal(path, 'WH-01 / A Bölgesi / Raf 2');
    assert.deepEqual(getDescendantLocationIds('loc_a', sampleLocations), ['loc_a', 'loc_a1']);

    const items: StockItem[] = [{
      id: 'si1', partId: 'p1', productCode: 'ST-101', productName: samplePart.productName,
      warehouseId: 'wh1', locationId: 'loc_a1', quantity: 90, reservedQty: 0, status: 'OK', unitCost: 10, updatedAt: '2026-04-01'
    }];
    const tree = buildLocationTree('wh1', sampleLocations, items);
    const zoneNode = tree.find(n => n.location.id === 'loc_a')!;
    assert.equal(zoneNode.recursiveQty, 90);

    const util = computeWarehouseUtilization(sampleWarehouses, sampleLocations, items, [samplePart], 85);
    assert.equal(util[0].utilizationPct, 90);
    assert.equal(util[0].status, 'warning');
  });
});
