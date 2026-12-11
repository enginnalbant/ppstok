import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initWasmFromBytes } from '../../../core/wasm/wasm-engine';
import { computeCariAnalizSummary, computeCariReportingSummary } from '../../cari/logic/cari-analytics.utils';
import { computeAutoReorderProposals, computeSmartAnalysisSelection } from '../../purchasing/logic/auto-reorder.utils';
import { computeRecommendedReorderQty } from '../../inventory/logic/stock-indicators.utils';
import { applyTextTransform, computeTextStats } from './text-transform.utils';

describe('Feature Logic Rust/WASM Integration Parity', () => {
  it('verifies Cari, Purchasing, Inventory, and Tools feature utilities execute via WASM', async () => {
    const wasmBytes = readFileSync(resolve('src/assets/wasm/siparis_engine.wasm'));
    assert.equal(await initWasmFromBytes(wasmBytes), true);

    const cariRep = computeCariReportingSummary(
      [
        { date: '2026-01-01', dueDate: '2026-01-10', debit: 200, credit: 500 } as never,
        { date: '2026-01-20', dueDate: '2026-01-24', debit: 100, credit: 300 } as never
      ],
      '2026-01-20',
      '2026-01-27'
    );
    assert.equal(cariRep.netBalance, 500);
    assert.equal(cariRep.overdueCount, 1);
    assert.equal(cariRep.upcomingCount, 1);

    const analiz = computeCariAnalizSummary([
      { otifScore: 90, avgDelay: 1, totalSpend: 600 } as never,
      { otifScore: 60, avgDelay: 5, totalSpend: 400 } as never
    ]);
    assert.equal(analiz.avgOtif, 75);
    assert.equal(analiz.dependencyRatio, 100);
    assert.equal(analiz.lowPerfVendors.length, 1);

    const proposals = computeAutoReorderProposals(
      [{ productName: 'Çelik Profil', productCode: 'CP-01', currentStock: 5, safetyStock: 20 } as never],
      [{ productName: 'Çelik Profil', productCode: 'CP-01', quantity: 5, status: 'Beklemede' } as never],
      [],
      []
    );
    assert.equal(proposals.length, 1);
    assert.equal(proposals[0].shortageQty, 10);

    const sel = computeSmartAnalysisSelection(
      {
        items: [
          { id: 'i1', quantity: 10, price: 100, quotes: [{ supplier: 'A', price: 90 }, { supplier: 'B', price: 80 }] },
          { id: 'i2', quantity: 5, price: 200, quotes: [{ supplier: 'A', price: 210 }, { supplier: 'B', price: 180 }] }
        ]
      } as never,
      'singleSupplier'
    );
    assert.deepEqual(sel, { i1: 1, i2: 1 });

    assert.equal(computeRecommendedReorderQty(4, 10), 26);
    assert.equal(applyTextTransform('İstanbul Çelik Sipariş 100', 'slugify'), 'istanbul-celik-siparis-100');
    assert.deepEqual(computeTextStats('Merhaba\nDünya'), { charCount: 13, wordCount: 2, lineCount: 2 });
  });
});
