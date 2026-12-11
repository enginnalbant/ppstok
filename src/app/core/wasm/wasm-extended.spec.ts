import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initWasmFromBytes, isWasmReady } from './wasm-engine';
import {
  wasmClassifyOrderStatus,
  wasmComputeAggregateFulfillmentRatio,
  wasmComputeBatchFinancials,
  wasmComputeFulfillmentPct,
  wasmComputeTrendHeights
} from './wasm-analytics';
import {
  wasmComputeAutoReorderBatch,
  wasmComputeCariReportingSummary,
  wasmComputeVendorSummary,
  wasmSelectBestSingleSupplier
} from './wasm-cari-purchasing';
import {
  wasmCariAbbreviation,
  wasmClassifyShipmentStatus,
  wasmCleanTurkishMojibake,
  wasmComputeTextStats,
  wasmIsInternationalAddress,
  wasmNormalizeTurkish,
  wasmTurkishTextTransform
} from './wasm-text';

describe('Extended Rust/WASM Core Engine Parity', () => {
  it('loads WASM and verifies vectorized batch financials, order status, and trend heights', async () => {
    const wasmBytes = readFileSync(resolve('src/assets/wasm/siparis_engine.wasm'));
    assert.equal(await initWasmFromBytes(wasmBytes), true);
    assert.equal(isWasmReady(), true);

    const batch = wasmComputeBatchFinancials([
      10, 100, 10, 20, 0, 5, 10,
      1, 120, 0, 20, 1, 9, 10
    ]);
    assert.ok(batch);
    assert.ok(Math.abs(batch.totalSubtotal - 1000) < 1e-6);
    assert.ok(Math.abs(batch.totalVat - 200) < 1e-6);
    assert.ok(Math.abs(batch.totalNetPayable - 1092) < 1e-6);

    assert.equal(wasmClassifyOrderStatus(false, false, false, [10, 10], [15, 5]), 'Kısmi Teslim');
    assert.equal(wasmComputeFulfillmentPct([10, 10], [15, 5]), 75);
    assert.equal(wasmComputeAggregateFulfillmentRatio([100, 50], [75, 25]), 67);
    assert.deepEqual(wasmComputeTrendHeights([0, 50, 100]), [6, 50, 100]);
  });

  it('verifies Cari reporting, vendor portfolio summary, auto-reorder batch, and supplier optimization', () => {
    const cari = wasmComputeCariReportingSummary([200, 50, 100], [500, 0, 300], [1, 1, 2]);
    assert.deepEqual(cari, {
      totalDebit: 350,
      totalCredit: 800,
      netBalance: 450,
      overdueCount: 2,
      upcomingCount: 1,
      overdueTotal: 250,
      upcomingTotal: 200
    });

    const vendor = wasmComputeVendorSummary([90, 60, 80], [1, 5, 0], [500, 300, 200]);
    assert.deepEqual(vendor, {
      totalCount: 3,
      avgOtif: 77,
      avgDelay: 2,
      totalSpend: 1000,
      dependencyRatio: 80,
      lowPerfCount: 1
    });

    const reorder = wasmComputeAutoReorderBatch([5, 20, 2, 3, 4, 15, 10, 0, 0, 0]);
    assert.deepEqual(reorder, { coverage: [14, 15], shortage: [6, 0] });

    const bestIdx = wasmSelectBestSingleSupplier([10, 5], [100, 200], [90, 210, 85, 180, 120, -1], 3);
    assert.equal(bestIdx, 1);
  });

  it('verifies Turkish text transforms, stats, mojibake cleaning, normalization, and shipment classification', () => {
    assert.equal(wasmTurkishTextTransform('istanbul çelik', 'uppercase'), 'İSTANBUL ÇELİK');
    assert.equal(wasmTurkishTextTransform('İSTANBUL IŞIK', 'lowercase'), 'istanbul ışık');
    assert.equal(wasmTurkishTextTransform('İstanbul Çelik Sipariş 100', 'slugify'), 'istanbul-celik-siparis-100');
    assert.deepEqual(wasmComputeTextStats('Merhaba\nDünya test'), { charCount: 18, wordCount: 3, lineCount: 2 });
    assert.equal(wasmCariAbbreviation('Şahin Çelik A.Ş.'), 'SAHI');
    assert.equal(wasmCleanTurkishMojibake('Onayland\uFFFD'), 'Onaylandı');
    assert.equal(wasmNormalizeTurkish('  İSTANBUL   IŞIK  '), 'istanbul ışık');
    assert.equal(wasmIsInternationalAddress('Berlin Almanya Export'), true);
    assert.equal(wasmIsInternationalAddress('Bursa Nilüfer OSB'), false);
    assert.equal(wasmClassifyShipmentStatus('Sevk Edildi'), 'Sevk Edildi');
  });
});
