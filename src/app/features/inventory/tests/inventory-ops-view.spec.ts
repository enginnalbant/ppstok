import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StockLocation, StockReceipt } from '../../../models';
import {
  buildReceiptsExportCsv,
  buildReceiptsReminders,
  buildReceiptsSummary,
  buildStockQuickSummary,
  buildWarehouseAlerts,
  buildWarehouseOverviewMetrics,
  filterStockSummaries,
  filterWarehouseTreeNodes,
  getLocationTypeLabel
} from '../engines/inventory-ops-view.utils';
import type { PartStockSummary } from '../engines/stock-engine.utils';
import type { LocationTreeNode, WarehouseUtilizationSummary } from '../engines/warehouse-engine.utils';

const sampleReceipts: StockReceipt[] = [
  {
    id: 'r1', receiptNumber: 'FS-1001', movementType: 'Giriş', transactionDate: '2026-12-09T10:00:00Z',
    displayDateTime: '09.12.2026 10:00', itemCount: 2, totalQuantity: 45, description: 'Mal kabul',
    status: 'COMPLETED', personel: 'Depo', lines: []
  },
  {
    id: 'r2', receiptNumber: 'FS-1002', movementType: 'Çıkış', transactionDate: '2026-12-09T12:00:00Z',
    displayDateTime: '09.12.2026 12:00', itemCount: 1, totalQuantity: 15, description: 'Üretim sarf',
    status: 'REVERSED', personel: 'Depo', lines: []
  }
];

const sampleSummaries: PartStockSummary[] = [
  { partId: 'p1', productCode: 'ST-01', productName: 'Rulman', onHand: 5, reserved: 2, available: 3, incoming: 20, safetyStock: 10, maxStock: 50, unitCost: 100, totalValue: 500, health: 'critical' },
  { partId: 'p2', productCode: 'ST-02', productName: 'Cıvata', onHand: 80, reserved: 0, available: 80, incoming: 0, safetyStock: 10, maxStock: 100, unitCost: 5, totalValue: 400, health: 'healthy' }
];

const sampleUtils: WarehouseUtilizationSummary[] = [
  { warehouse: { id: 'w1', code: 'WH-01', name: 'Ana Depo', totalCapacity: 1000, address: '', active: true }, locationCount: 6, totalQty: 960, distinctSkuCount: 12, totalValue: 125000, utilizationPct: 96, status: 'critical' },
  { warehouse: { id: 'w2', code: 'WH-02', name: 'Yan Depo', totalCapacity: 500, address: '', active: true }, locationCount: 0, totalQty: 0, distinctSkuCount: 0, totalValue: 0, utilizationPct: 0, status: 'normal' }
];

describe('inventory-ops-view.utils', () => {
  it('computes receipts summary, reminders, and CSV export', () => {
    const summary = buildReceiptsSummary(sampleReceipts);
    assert.equal(summary.totalReceipts, 2);
    assert.equal(summary.totalItems, 3);
    assert.equal(summary.inboundQty, 45);
    assert.equal(summary.outboundQty, 15);
    assert.equal(summary.reversedCount, 1);

    const cards = buildReceiptsReminders(sampleReceipts);
    assert.ok(cards.some(c => c.kind === 'reversed' && c.targetId === 'r2'));
    assert.ok(cards.some(c => c.kind === 'multi' && c.targetId === 'r1'));

    const csv = buildReceiptsExportCsv(sampleReceipts);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('FS-1001'));
    assert.ok(csv.includes('İptal'));
  });

  it('aggregates and filters stock quick summaries', () => {
    const stats = buildStockQuickSummary(sampleSummaries);
    assert.equal(stats.totalSkus, 2);
    assert.equal(stats.totalOnHand, 85);
    assert.equal(stats.totalReserved, 2);
    assert.equal(stats.totalAvailable, 83);
    assert.equal(stats.totalIncoming, 20);
    assert.equal(stats.criticalCount, 1);

    assert.equal(filterStockSummaries(sampleSummaries, '', 'critical').length, 1);
    assert.equal(filterStockSummaries(sampleSummaries, '', 'reserved').length, 1);
    assert.equal(filterStockSummaries(sampleSummaries, '', 'incoming').length, 1);
    assert.equal(filterStockSummaries(sampleSummaries, 'cıvata', 'all').length, 1);
  });

  it('computes warehouse metrics, alerts, labels, and filters tree nodes', () => {
    const metrics = buildWarehouseOverviewMetrics(sampleUtils);
    assert.equal(metrics.warehouseCount, 2);
    assert.equal(metrics.locationCount, 6);
    assert.equal(metrics.avgUtilizationPct, 48);
    assert.equal(metrics.warningCount, 1);

    const alerts = buildWarehouseAlerts(sampleUtils);
    assert.ok(alerts.some(a => a.kind === 'capacity' && a.targetId === 'w1'));
    assert.ok(alerts.some(a => a.kind === 'idle' && a.targetId === 'w2'));
    assert.equal(getLocationTypeLabel('rack'), 'Raf Bloğu');
    assert.equal(getLocationTypeLabel('staging'), 'Kabul / Sevk');

    const loc: StockLocation = { id: 'l1', warehouseId: 'w1', code: 'A1-R1', name: 'Raf 1', pathString: 'WH-01 / Raf 1', locationType: 'rack', capacity: 100, barcode: 'INV-SL-A1' };
    const nodes: LocationTreeNode[] = [{ location: loc, depth: 0, directQty: 40, recursiveQty: 40, skuCount: 2, utilizationPct: 40, children: [] }];
    assert.equal(filterWarehouseTreeNodes(nodes, 'a1', 'rack').length, 1);
    assert.equal(filterWarehouseTreeNodes(nodes, '', 'bin').length, 0);
  });
});
