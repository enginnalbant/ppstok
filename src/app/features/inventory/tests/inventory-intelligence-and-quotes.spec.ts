import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  InventoryLedgerEntry, PurchaseQuotationComparison, Siparis, StockItem, StockLocation, StokKarti, SupplierPart, Warehouse
} from '../../../models';
import { buildAnalyticsCsv, computeInventoryAnalyticsReport } from '../engines/analytics-engine.utils';
import { decodeBarcode, encodeShortBarcode, generateBarcodeSvgBars, resolveScannedBarcode } from '../engines/barcode-engine.utils';
import { evaluateRuleBasedIntelligence } from '../engines/intelligence-engine.utils';
import { DEFAULT_INVENTORY_SETTINGS } from '../engines/inventory-defaults.utils';
import { detectRepeatedDiscrepancies, mergeUnifiedLedger } from '../engines/ledger-engine.utils';
import { computePurchaseRequirements, evaluateQuotationComparison, upsertQuotationSlot } from '../engines/purchasing-engine.utils';
import { compareSuppliersForPart } from '../engines/supplier-engine.utils';

const partLow: StokKarti = {
  id: 'p_low', productCode: 'ST-200', productName: '24V Güç Kaynağı', unit: 'Adet',
  safetyStock: 30, initialQty: 5, purchasePrice: 400, category: 'Elektrik'
};

describe('Purchasing & 3-Supplier Quotation Comparison Engine', () => {
  it('computes explainable purchase requirements factoring incoming orders', () => {
    const orders: Siparis[] = [{
      id: 'o1', cariId: 'c1', date: '2026-04-01', orderNo: 'PO-200', vadeDays: 30, currency: '₺',
      items: [{ id: 'it1', productCode: 'ST-200', productName: partLow.productName, quantity: 10, price: 410, vatRate: 20, deliveries: [] }]
    }];
    const reqs = computePurchaseRequirements([partLow], [], orders);
    assert.equal(reqs.length, 1);
    assert.equal(reqs[0].netCoverage, 15);
    assert.equal(reqs[0].recommendedOrderQty, 45);
    assert.ok(reqs[0].explanation.includes('Kullanılabilir'));
  });

  it('enforces max 3 quotes per item and evaluates savings vs historical price', () => {
    let comp: PurchaseQuotationComparison = {
      id: 'pq1', partId: 'p_low', productCode: 'ST-200', productName: partLow.productName,
      requestedQty: 20, createdAt: '2026-04-01', updatedAt: '2026-04-01', status: 'Taslak',
      historicalAvgPrice: 350, quotes: []
    };

    const r1 = upsertQuotationSlot(comp, { slotIndex: 1, cariId: 'c1', supplierName: 'Alfa Ltd', unitPrice: 420, currency: '₺', leadTimeDays: 10 });
    assert.equal(r1.ok, true);
    comp = r1.updated!;

    const r2 = upsertQuotationSlot(comp, { slotIndex: 2, cariId: 'c2', supplierName: 'Beta AŞ', unitPrice: 400, currency: '₺', leadTimeDays: 5 });
    assert.equal(r2.ok, true);
    comp = r2.updated!;

    const r3 = upsertQuotationSlot(comp, { slotIndex: 3, cariId: 'c3', supplierName: 'Gama San', unitPrice: 450, currency: '₺', leadTimeDays: 7 });
    assert.equal(r3.ok, true);
    comp = r3.updated!;

    // Reject 4th slot
    const r4 = upsertQuotationSlot(comp, { slotIndex: 4 as unknown as 1, cariId: 'c4', supplierName: 'Delta', unitPrice: 390, currency: '₺', leadTimeDays: 4 });
    assert.equal(r4.ok, false);

    const ev = evaluateQuotationComparison(comp);
    assert.equal(ev.quoteCount, 3);
    assert.equal(ev.bestPriceSlot?.supplierName, 'Beta AŞ');
    assert.equal(ev.fastestLeadSlot?.supplierName, 'Beta AŞ');
    assert.equal(ev.savingsVsHighest, 1000); // (450 - 400) * 20
    assert.equal(ev.deltaVsHistoricalPct, 14); // (400 - 350) / 350 ~= +14%
  });
});

describe('Barcode, Supplier, Ledger & Rule-Based Intelligence Engines', () => {
  it('encodes, decodes, resolves barcodes and generates deterministic SVG bars', () => {
    const code = encodeShortBarcode('INV-', 'PA', 'ST-200');
    assert.equal(code, 'INV-PA-ST-200');
    const decoded = decodeBarcode(code, 'INV-');
    assert.equal(decoded.format, 'short');
    assert.equal(decoded.entityType, 'PA');
    assert.equal(decoded.entityId, 'ST-200');

    const jsonDecoded = decodeBarcode('{"stocklocation":"loc_1"}');
    assert.equal(jsonDecoded.entityType, 'SL');
    assert.equal(jsonDecoded.entityId, 'loc_1');

    const resolved = resolveScannedBarcode(code, [partLow], [], []);
    assert.equal(resolved.matched, true);
    assert.equal(resolved.part?.id, 'p_low');

    const svg = generateBarcodeSvgBars(code);
    assert.ok(svg.bars.length > 10 && svg.totalWidth > 50);
  });

  it('evaluates supplier comparison, discrepancies, analytics CSV, and explainable intelligence', () => {
    const sp: SupplierPart[] = [
      { id: 'sp1', cariId: 'c1', cariName: 'Alfa', partId: 'p_low', productCode: 'ST-200', productName: partLow.productName, supplierSku: 'A-200', unitPrice: 410, currency: '₺', leadTimeDays: 8, lastUpdated: '2026-04-01', priceHistory: [{ date: '2026-02-01', unitPrice: 380, currency: '₺' }] },
      { id: 'sp2', cariId: 'c2', cariName: 'Beta', partId: 'p_low', productCode: 'ST-200', productName: partLow.productName, supplierSku: 'B-200', unitPrice: 390, currency: '₺', leadTimeDays: 4, lastUpdated: '2026-04-01', priceHistory: [] }
    ];
    const cmp = compareSuppliersForPart('ST-200', sp, []);
    assert.equal(cmp[0].isLowestPrice, true);
    assert.equal(cmp[0].supplierPart.cariName, 'Beta');

    const ledger: InventoryLedgerEntry[] = [
      { id: 'l1', transactionId: 'T1', idempotencyKey: 'k1', operationType: 'ADJUST', partId: 'p_low', productCode: 'ST-200', productName: partLow.productName, quantityDelta: -3, previousQty: 10, resultingQty: 7, timestamp: '2026-04-02T10:00:00Z', actor: 'A' },
      { id: 'l2', transactionId: 'T2', idempotencyKey: 'k2', operationType: 'RECONCILE', partId: 'p_low', productCode: 'ST-200', productName: partLow.productName, quantityDelta: -2, previousQty: 7, resultingQty: 5, timestamp: '2026-04-03T10:00:00Z', actor: 'A' }
    ];
    assert.equal(detectRepeatedDiscrepancies(ledger, 2).length, 1);
    assert.equal(mergeUnifiedLedger(ledger, []).length, 2);

    const whs: Warehouse[] = [{ id: 'w1', code: 'W1', name: 'Ana', totalCapacity: 10, active: true }];
    const locs: StockLocation[] = [{ id: 'loc1', warehouseId: 'w1', parentId: null, code: 'R1', name: 'R1', pathString: 'W1 / R1', locationType: 'rack', capacity: 10 }];
    const items: StockItem[] = [{ id: 'si1', partId: 'p_low', productCode: 'ST-200', productName: partLow.productName, warehouseId: 'w1', locationId: 'loc1', quantity: 9, reservedQty: 0, status: 'OK', unitCost: 400, updatedAt: '2026-04-03' }];

    const report = computeInventoryAnalyticsReport([partLow], items, whs, locs, ledger, [], sp, 30, Date.parse('2026-04-05T00:00:00Z'));
    assert.equal(report.totalUnits, 9);
    assert.ok(buildAnalyticsCsv(report).includes('Elektrik'));

    const insights = evaluateRuleBasedIntelligence({
      parts: [partLow], stockItems: items, warehouses: whs, locations: locs,
      ledger, orders: [], quotations: [], settings: DEFAULT_INVENTORY_SETTINGS
    });
    assert.ok(insights.some(i => i.category === 'stock'));
    assert.ok(insights.some(i => i.category === 'operational' && i.title.includes('Yüksek Doluluk')));
    assert.ok(insights.some(i => i.category === 'operational' && i.title.includes('Tekrarlayan Sayım Farkı')));
    assert.ok(insights.every(i => i.explanation.length > 10 && Boolean(i.basisLabel)));
  });
});
