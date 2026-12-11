import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { InventoryLedgerEntry, StockItem, StokHareketi, StokKarti } from '../../../models';
import {
  buildCategoryValueChartDataset,
  buildHealthChartDataset,
  buildMovementChartDataset,
  buildProductInspectModel,
  getMovementTypeTone,
  getStockHealthMeta
} from '../engines/inventory-view-helpers.utils';
import type { PartStockSummary } from '../engines/stock-engine.utils';

describe('Inventory View & Chart Helper Engines', () => {
  it('builds consistent health, movement, and category chart datasets', () => {
    const healthChart = buildHealthChartDataset({ out: 1, critical: 2, warning: 3, healthy: 10, excess: 4 });
    assert.equal(healthChart.labels.length, 5);
    assert.deepEqual(healthChart.datasets[0].data, [1, 2, 3, 10, 4]);

    const days = Array.from({ length: 18 }, (_, i) => ({
      date: `2026-04-${String(i + 1).padStart(2, '0')}`,
      inQty: i + 1,
      outQty: i,
      netQty: 1
    }));
    const mvChart = buildMovementChartDataset(days);
    assert.equal(mvChart.labels.length, 14);
    assert.equal(mvChart.labels[0], '04-05');
    assert.equal(mvChart.datasets[0].data.length, 14);

    const catChart = buildCategoryValueChartDataset([
      { category: 'Metal', skuCount: 3, totalQty: 100, totalValue: 12500.4, sharePct: 60 },
      { category: 'Elektrik', skuCount: 2, totalQty: 20, totalValue: 8400.7, sharePct: 40 }
    ], 1);
    assert.equal(catChart.metricKind, 'value');
    assert.deepEqual(catChart.labels, ['Metal']);
    assert.deepEqual(catChart.datasets[0].data, [12500]);

    const skuFallbackChart = buildCategoryValueChartDataset([
      { category: 'Genel', skuCount: 927, totalQty: 40, totalValue: 0, sharePct: 100 }
    ], 6);
    assert.equal(skuFallbackChart.metricKind, 'sku');
    assert.deepEqual(skuFallbackChart.datasets[0].data, [927]);
  });

  it('constructs complete product inspection payload with location availability and slip history', () => {
    const part: StokKarti = {
      id: 'p1', productCode: 'ST-500', productName: 'Rulman 6204', unit: 'Adet', safetyStock: 10, initialQty: 25
    };
    const summary: PartStockSummary = {
      partId: 'p1', productCode: 'ST-500', productName: 'Rulman 6204',
      onHand: 25, reserved: 5, available: 20, incoming: 10, safetyStock: 10, maxStock: 100, unitCost: 100, totalValue: 2500, health: 'healthy'
    };
    const stockItems: StockItem[] = [{
      id: 'si1', partId: 'p1', productCode: 'ST-500', productName: 'Rulman 6204',
      warehouseId: 'wh1', locationId: 'loc1', quantity: 25, reservedQty: 5, status: 'OK', updatedAt: '2026-04-10'
    }];
    const locMap = new Map([['loc1', 'WH-01 / A1 Raf']]);
    const slips: StokHareketi[] = [{
      id: 'sh1', date: '2026-04-10', fisNo: 'FIS-01', type: 'Giriş', productCode: 'ST-500', productName: 'Rulman 6204', quantity: 10
    }];
    const ledger: InventoryLedgerEntry[] = [{
      id: 'l1', transactionId: 'TX1', idempotencyKey: 'k1', operationType: 'RECEIVE',
      partId: 'p1', productCode: 'ST-500', productName: 'Rulman 6204', quantityDelta: 10,
      previousQty: 15, resultingQty: 25, timestamp: '2026-04-10T10:00:00Z', actor: 'Sistem'
    }];

    const model = buildProductInspectModel(part, summary, stockItems, locMap, slips, ledger);
    assert.equal(model.locations[0].locationPath, 'WH-01 / A1 Raf');
    assert.equal(model.locations[0].availableQty, 20);
    assert.equal(model.recentSlips.length, 1);
    assert.equal(model.recentLedger.length, 1);
    assert.equal(getStockHealthMeta('critical').label, 'Kritik');
    assert.equal(getMovementTypeTone('Fire/Hurda').label, 'Fire / Hurda');
  });

  it('formats KPI currency, 30-day volume chart, depletion forecast, and event stream badges', async () => {
    const mod = await import('../engines/overview-metrics.utils');
    assert.equal(mod.formatCompactTry(14_200_000), '14,2M ₺');
    assert.equal(mod.computeHealthSharePct({ out: 1, critical: 1, warning: 0, healthy: 6, excess: 2 }), 80);

    const timeline = Array.from({ length: 35 }, (_, i) => ({
      date: `2026-03-${String((i % 28) + 1).padStart(2, '0')}`,
      inQty: 10 + i,
      outQty: 4 + (i % 5),
      netQty: 6
    }));
    const chart = mod.buildThirtyDayVolumeChartData(timeline);
    assert.equal(chart.labels.length, 30);
    assert.equal(chart.datasets.length, 3);
    assert.equal(chart.datasets[2].type, 'line');

    const rows = mod.buildCriticalForecastRows(
      [{
        partId: 'p1', productCode: 'PP-1', productName: 'Sac 5mm', onHand: 10, reserved: 0,
        available: 10, incoming: 0, safetyStock: 20, maxStock: 100, unitCost: 50, totalValue: 500, health: 'critical'
      }],
      [{ id: 'p1', productCode: 'PP-1', productName: 'Sac 5mm', unit: 'Adet', safetyStock: 20, initialQty: 10 }],
      [{
        id: 'l1', transactionId: 'T1', idempotencyKey: 'k1', operationType: 'ISSUE',
        partId: 'p1', productCode: 'PP-1', productName: 'Sac 5mm', quantityDelta: -60,
        previousQty: 70, resultingQty: 10, timestamp: '2026-04-01T10:00:00Z', actor: 'Ali'
      }]
    );
    assert.equal(rows[0].depletionLabel, '5 Gün (Kritik)');
    assert.equal(rows[0].isUrgent, true);
    assert.ok(rows[0].sparkPath.startsWith('M '));

    const evMeta = mod.mapEventStreamMeta({
      id: 'e1', type: 'StockReceived', producer: 'inv', timestamp: '2026-04-10T11:51:00Z',
      entityId: 'p1', summary: 'Mal kabul', actor: 'Engin Nalbant', severity: 'success'
    });
    assert.equal(evMeta.initials, 'EN');
    assert.equal(evMeta.badgeLabel, 'Tamamlandı');
    assert.equal(evMeta.timeLabel, '11:51');
  });

  it('computes top valued bars, consumption gauge, category breakdown, and report CSV exports', async () => {
    const rep = await import('../engines/stock-report-view.utils');
    const bars = rep.buildTopStockBarRows([
      { partId: '1', productCode: 'A1', productName: 'Motor', onHand: 10, reserved: 0, available: 10, incoming: 0, safetyStock: 5, maxStock: 50, unitCost: 200, totalValue: 2000, health: 'healthy' },
      { partId: '2', productCode: 'A2', productName: 'Sac', onHand: 50, reserved: 0, available: 50, incoming: 0, safetyStock: 10, maxStock: 100, unitCost: 10, totalValue: 500, health: 'healthy' }
    ]);
    assert.equal(bars[0].productCode, 'A1');
    assert.equal(bars[0].barPct, 100);
    assert.equal(bars[1].barPct, 25);

    const catShare = rep.buildCategoryShareSummary([
      { category: 'Hammadde', skuCount: 4, totalQty: 40, totalValue: 400, sharePct: 40 },
      { category: 'Elektrik', skuCount: 3, totalQty: 30, totalValue: 300, sharePct: 30 },
      { category: 'Makine', skuCount: 2, totalQty: 20, totalValue: 200, sharePct: 20 },
      { category: 'Ambalaj', skuCount: 1, totalQty: 10, totalValue: 100, sharePct: 10 }
    ]);
    assert.equal(catShare.length, 4);
    assert.equal(catShare[3].label, 'Diğer');
    assert.equal(catShare[3].pct, 10);

    const csv = rep.buildStockReportCsv('critical', [], [
      { partId: '1', productCode: 'CR1', productName: 'Rulman', onHand: 0, reserved: 0, available: 0, incoming: 0, safetyStock: 10, maxStock: 50, unitCost: 50, totalValue: 0, health: 'out' },
      { partId: '2', productCode: 'OK1', productName: 'Civata', onHand: 50, reserved: 0, available: 50, incoming: 0, safetyStock: 10, maxStock: 100, unitCost: 2, totalValue: 100, health: 'healthy' }
    ], [], []);
    assert.ok(csv.includes('CR1'));
    assert.ok(!csv.includes('OK1'));
  });

  it('computes ABC/XYZ matrix, multi-scenario projection series, turnover, and EOQ rows', async () => {
    const an = await import('../engines/stock-analysis-view.utils');
    assert.equal(an.computeTurnoverMultiplier(120, 400, 30), '3.7x');

    const matrix = an.computeAbcXyzSummary([
      { partId: '1', productCode: 'P1', productName: 'A', onHand: 30, reserved: 0, available: 30, incoming: 0, safetyStock: 10, maxStock: 100, unitCost: 10, totalValue: 300, health: 'healthy' },
      { partId: '2', productCode: 'P2', productName: 'B', onHand: 0, reserved: 0, available: 0, incoming: 0, safetyStock: 10, maxStock: 100, unitCost: 10, totalValue: 0, health: 'out' }
    ]);
    assert.equal(matrix.axPct, 50);
    assert.equal(matrix.czPct, 50);
    assert.equal(matrix.dots.length, 2);

    const chart = an.buildMultiScenarioChartData([
      { label: 'Eki', quantity: 100, isForecast: false, heightPct: 50 },
      { label: 'Kas', quantity: 120, isForecast: false, heightPct: 60 },
      { label: 'Ara (Mevcut)', quantity: 140, isForecast: false, heightPct: 70 },
      { label: 'Oca (Tahmin)', quantity: 160, isForecast: true, heightPct: 80 },
      { label: 'Şub (Tahmin)', quantity: 180, isForecast: true, heightPct: 90 },
      { label: 'Mar (Tahmin)', quantity: 200, isForecast: true, heightPct: 100 }
    ], { showOptimistic: true, showPessimistic: true, showSeasonality: true });
    assert.equal(chart.labels.length, 6);
    assert.equal(chart.datasets.length, 6);

    const eoq = an.buildEoqProposalRows(
      [{ partId: '1', productCode: 'PP1', productName: 'Sac', unit: 'Ad', onHand: 0, reserved: 0, available: 0, incoming: 0, safetyStock: 20, netCoverage: 0, recommendedOrderQty: 40, urgency: 'Kritik', explanation: 'test' }],
      [{ id: '1', productCode: 'PP1', productName: 'Sac', unit: 'Ad', safetyStock: 20, initialQty: 0 }],
      [], [], 'eoq'
    );
    assert.equal(eoq[0].analysisType, 'EOQ Optimizasyonu');
    assert.equal(eoq[0].recommendedEoq, 40);
  });
});



