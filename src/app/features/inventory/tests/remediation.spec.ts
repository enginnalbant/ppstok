import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasRolePermission } from '../../../models/auth.models';
import { computeCanonicalInventoryStats } from '../../../core/domain/inventory-stats.utils';
import { buildInventoryReconciliationReport } from '../../../core/domain/inventory-reconciliation.utils';
import { auditSupplierDataQuality, auditProductDataQuality } from '../../../core/domain/data-quality.utils';
import { computePartStockSummary } from '../engines/stock-engine.utils';
import { computeWarehouseUtilization } from '../engines/warehouse-engine.utils';
import type { Cari, StockItem, StockLocation, StokKarti, Warehouse } from '../../../models';

test('P0 Auth RBAC: least-privilege permission matrix enforced', () => {
  assert.equal(hasRolePermission('admin', 'users:manage'), true);
  assert.equal(hasRolePermission('inventory_manager', 'inventory:delete'), true);
  assert.equal(hasRolePermission('inventory_manager', 'users:manage'), false);
  assert.equal(hasRolePermission('operator', 'inventory:write'), true);
  assert.equal(hasRolePermission('operator', 'inventory:delete'), false);
  assert.equal(hasRolePermission('viewer', 'inventory:read'), true);
  assert.equal(hasRolePermission('viewer', 'inventory:write'), false);
  assert.equal(hasRolePermission('restricted', 'inventory:read'), false);
  assert.equal(hasRolePermission('restricted', 'inventory:read', ['inventory:read']), true);
});

test('P0 Security Rules: zero open-access (if true) rules in firestore.rules', () => {
  const rules = readFileSync('firestore.rules', 'utf8');
  assert.equal(/if\s+true\s*;/.test(rules), false, 'firestore.rules must not contain any "if true;" rule');
  assert.ok(rules.includes('request.auth != null'), 'firestore.rules must enforce authentication');
});

test('P0 Inventory Integrity: Available = Physical - Reserved never exceeds Physical even with negative balances', () => {
  const parts: StokKarti[] = [
    { id: 'p1', productCode: 'PP004000', productName: 'CEM KİLİT SİYAH', unit: 'Adet', initialQty: -100, safetyStock: 10 },
    { id: 'p2', productCode: 'PP000608', productName: 'KISA BEYAZ YAY', unit: 'Adet', initialQty: 500, safetyStock: 20 },
  ];
  const s1 = computePartStockSummary(parts[0], [], []);
  assert.equal(s1.onHand, -100);
  assert.equal(s1.available, -100);

  const stats = computeCanonicalInventoryStats(parts, []);
  assert.equal(stats.totalPhysicalStock, 400);
  assert.equal(stats.totalReservedStock, 0);
  assert.equal(stats.totalAvailableStock, 400);
  assert.ok(stats.totalAvailableStock <= stats.totalPhysicalStock);
  assert.equal(stats.negativeStockCount, 1);
  assert.equal(stats.outOfStockCount, 1);
});

test('P0 Reconciliation: detects negative stock, duplicates, and orphans without mutating source records', () => {
  const parts: StokKarti[] = [
    { id: 'p1', productCode: 'PP004000', productName: 'CEM KİLİT SİYAH', unit: 'Adet', initialQty: -100, safetyStock: 10 },
    { id: 'p2', productCode: 'PP004000', productName: 'CEM KİLİT SİYAH DUP', unit: 'Adet', initialQty: 10, safetyStock: 5 },
  ];
  const items: StockItem[] = [
    { id: 'si-orphan', partId: 'missing-id', productCode: 'GHOST', warehouseId: 'w1', locationId: 'l1', quantity: 5, reservedQty: 0, status: 'OK', updatedAt: '' },
  ];
  const report = buildInventoryReconciliationReport(parts, items);
  assert.ok(report.findings.some((f) => f.rootCause === 'negative_historical_balance'));
  assert.ok(report.findings.some((f) => f.rootCause === 'duplicate_product_code'));
  assert.ok(report.findings.some((f) => f.rootCause === 'orphaned_stock_item'));
  assert.equal(parts[0].initialQty, -100); // historical balance untouched
});

test('P1 Warehouse Occupancy: accurate over-capacity percentage (no 150% cap) & no sublocation double-counting', () => {
  const whs: Warehouse[] = [{ id: 'w1', code: 'ANA', name: 'Ana Depo', totalCapacity: 5000, active: true }];
  const locs: StockLocation[] = [
    { id: 'l1', warehouseId: 'w1', code: 'A', name: 'Bölge A', pathString: 'ANA / Bölge A', locationType: 'zone', capacity: 3000 },
    { id: 'l2', warehouseId: 'w1', parentId: 'l1', code: 'A1', name: 'Raf 1', pathString: 'ANA / Bölge A / Raf 1', locationType: 'rack', capacity: 1500 },
  ];
  const items: StockItem[] = [
    { id: 'si1', partId: 'p1', productCode: 'PP1', warehouseId: 'w1', locationId: 'l2', quantity: 10139, reservedQty: 0, status: 'OK', updatedAt: '' },
  ];
  const utils = computeWarehouseUtilization(whs, locs, items, []);
  assert.equal(utils[0].totalQty, 10139);
  assert.equal(utils[0].utilizationPct, 203); // exact 10139 / 5000 * 100 = 202.78 -> 203%, NOT capped at 150%
  assert.equal(utils[0].overCapacity, true);
  assert.equal(utils[0].capacityAvailable, true);
});

test('P1/P2 PWA & Security Config: valid manifest, robots.txt disallow, and vercel security headers', () => {
  const manifest = JSON.parse(readFileSync('src/manifest.webmanifest', 'utf8'));
  assert.equal(manifest.short_name, 'PPSTOK');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);

  const robots = readFileSync('src/robots.txt', 'utf8');
  assert.ok(robots.includes('Disallow: /'));

  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
  assert.equal(vercel.builds, undefined, 'legacy builds property must be removed');
  const headerKeys = vercel.headers.flatMap((h: { headers: { key: string }[] }) => h.headers.map((x) => x.key));
  for (const key of ['Content-Security-Policy', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy', 'X-Frame-Options', 'Strict-Transport-Security']) {
    assert.ok(headerKeys.includes(key), `Missing security header: ${key}`);
  }
});

test('P2 Data Quality: detects corrupted supplier names like ÖÖÖÖÖdendiii while preserving Turkish UTF-8', () => {
  const suppliers: Cari[] = [
    { id: 'c1', name: 'ÖÖÖÖÖdendiii', phone: '', address: '', type: 'Tedarikçi' },
    { id: 'c2', name: 'Çelik Makina A.Ş.', phone: '', address: '', type: 'Tedarikçi' },
    { id: 'c3', name: 'çelik makina a.ş.', phone: '', address: '', type: 'Tedarikçi' },
  ];
  const findings = auditSupplierDataQuality(suppliers);
  assert.ok(findings.some((f) => f.recordId === 'c1' && f.kind === 'repeated_characters'));
  assert.ok(findings.some((f) => f.recordId === 'c3' && f.kind === 'duplicate_name'));
  assert.equal(findings.some((f) => f.recordId === 'c2'), false);
  assert.equal(auditProductDataQuality([{ id: 'p1', productCode: 'PP1', productName: 'ŞİŞE ÇELİK', unit: 'Adet', initialQty: 1, safetyStock: 0 }]).length, 0);
});
