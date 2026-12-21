import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { buildStructuredReport, computeAnalyticsDashboard } from './bi-analytics-forecast.engine.ts';
import type { LiveBusinessSnapshot } from './ai-intent-router.utils.ts';
import {
  DEFAULT_MODEL_VERSIONS,
  buildUnslothQloraJsonl,
  deriveCandidateRuleFromFeedback,
  runDeterministicEvaluationSuite
} from './learning-evaluation.engine.ts';

const SAMPLE_SNAP: LiveBusinessSnapshot = {
  stocks: [
    { id: 'st1', productCode: 'PP001298', productName: '5MM SAC', unit: 'Ad', initialQty: 5, safetyStock: 28, warehouseId: 'wh1', updatedAt: '2026-12-01' },
    { id: 'st2', productCode: 'PP001304', productName: '3MM GALVANIZ SAC', unit: 'Ad', initialQty: 90, safetyStock: 20, warehouseId: 'wh1', updatedAt: '2026-12-01' }
  ],
  orders: [
    {
      id: 'ord1', orderNo: 'SIP-01', cariId: 'c1', date: '2026-11-20', vadeDays: 10, currency: '₺',
      siparisDurumu: 'Yolda', cancelled: false,
      items: [{ id: 'it1', productCode: 'PP001298', productName: '5MM SAC', quantity: 10, price: 4000, vatRate: 20, deliveries: [] }]
    }
  ],
  cariler: [{ id: 'c1', name: 'Anadolu Metal A.Ş.' }],
  cariMovements: [
    { id: 'm1', cariId: 'c1', type: 'ALIŞ FATURASI', direction: 'B', amount: 50000, currency: '₺', description: 'Fatura', documentNo: 'F-01', date: '2026-12-01', dueDate: '2026-12-10' },
    { id: 'm2', cariId: 'c1', type: 'ÖDEME', direction: 'A', amount: 20000, currency: '₺', description: 'Ödeme', documentNo: 'O-01', date: '2026-12-05', dueDate: '2026-12-05' }
  ],
  fasonIsler: [
    { id: 'f1', fasonNo: 'FSN-01', subcontractorId: 'c1', subcontractorName: 'Lazer Atölye', productId: 'st2', productName: 'Kesim', quantity: 40, receivedQty: 15, status: 'İŞLEMEDE', sentDate: '2026-12-01', expectedDate: '2026-12-05' }
  ],
  quotations: [],
  requisitions: []
};

describe('Phase 10 — Analytics KPI, Forecasting & Reporting Engine', () => {
  it('computes Stock Coverage Days, Reorder Point, Fason balance, and structured reports', () => {
    const dash = computeAnalyticsDashboard(SAMPLE_SNAP);
    assert.equal(dash.stock.criticalCount, 1);
    assert.equal(dash.stock.totalNetShortage, 13);
    assert.equal(dash.procurement.delayedOrderCount, 1);
    assert.equal(dash.procurement.totalOrderAmountTry, 40000);
    assert.equal(dash.cari.netBalanceTry, -30000);
    assert.equal(dash.fason.remainingAtSubcontractorQty, 25);
    assert.equal(dash.stockForecasts[0].riskLevel, 'KRİTİK');

    const report = buildStructuredReport('critical_stock_forecast', SAMPLE_SNAP, dash);
    assert.equal(report.rows.length, 2);
    assert.ok(report.citations.includes('Firestore: stoklar'));
  });
});

describe('Phase 11 & 12 — Learning Loop, QLoRA Export & 8-Task Evaluation Harness', () => {
  it('stages feedback as CANDIDATE rules until approved and exports valid Unsloth JSONL', () => {
    const fb = {
      id: 'fb_1', messageId: 'm1', promptText: '5MM SAC tedarikçi öner', responseExcerpt: 'Anadolu Metal seçilebilir.',
      decision: 'CORRECTED' as const, reason: 'Sac kalemlerinde teslim süresi kısa olan tedarikçiye öncelik ver.', createdAt: '2026-12-10T00:00:00Z'
    };
    const cand = deriveCandidateRuleFromFeedback(fb, []);
    assert.ok(cand);
    assert.equal(cand?.status, 'CANDIDATE');

    const approved = { ...cand!, status: 'APPROVED' as const };
    const jsonl = buildUnslothQloraJsonl([fb], [approved]);
    const parsedLines = jsonl.split('\n').map(line => JSON.parse(line));
    assert.equal(parsedLines.length, 2);
    assert.equal(parsedLines[0].instruction, '5MM SAC tedarikçi öner');
  });

  it('passes 8-task evaluation gate (>= 0.85) on healthy engine and blocks degraded regression model', () => {
    const okRun = runDeterministicEvaluationSuite(DEFAULT_MODEL_VERSIONS[0], SAMPLE_SNAP, false);
    assert.equal(okRun.totalCases, 8);
    assert.equal(okRun.passedCases, 8);
    assert.equal(okRun.meetsGate, true);

    const badRun = runDeterministicEvaluationSuite(DEFAULT_MODEL_VERSIONS[1], SAMPLE_SNAP, true);
    assert.equal(badRun.meetsGate, false);
    assert.ok(badRun.accuracyScore < 0.85);
  });

  it('aligns Python report, learning, and evaluation endpoints with Guide §16.1 contracts', () => {
    const pyMain = readFileSync(resolve('services/ai-service/api/main.py'), 'utf8');
    const pyRoutesOps = readFileSync(resolve('services/ai-service/api/routes_ops.py'), 'utf8');
    const combined = `${pyMain}\n${pyRoutesOps}`;
    assert.ok(combined.includes('/api/reports/pdf'));
    assert.ok(combined.includes('/api/reports/excel'));
    assert.ok(combined.includes('/api/ai/learning'));
    assert.ok(combined.includes('/api/ai/memory'));
    assert.ok(combined.includes('/api/ai/evaluation'));
  });
});
