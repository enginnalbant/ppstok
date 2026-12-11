import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { AI_PROVIDER_PRESETS } from '../../../models';
import { analyzeCriticalStock } from './ai-bi-analyzers.utils';
import { analyzeCariBalances, analyzeOpenOrders } from './ai-bi-orders-cari.utils';
import { analyzeFasonOperations, runDeterministicBiAnalysis } from './ai-bi-secondary.utils';
import { classifyBusinessIntent, type LiveBusinessSnapshot } from './ai-intent-router.utils';

const MOCK_SNAPSHOT: LiveBusinessSnapshot = {
  stocks: [
    { id: 's1', productCode: 'PP-100', productName: 'Polipropilen Granül', unit: 'kg', safetyStock: 500, initialQty: 120 },
    { id: 's2', productCode: 'AL-200', productName: 'Alüminyum Profil', unit: 'adet', safetyStock: 50, initialQty: 200 }
  ],
  orders: [
    {
      id: 'o1', cariId: 'c1', date: '2026-12-01', orderNo: 'SIP-2026-01', vadeDays: 30, currency: '₺',
      siparisDurumu: 'Kısmi Teslim', cancelled: false,
      items: [{ id: 'i1', productCode: 'PP-100', productName: 'Polipropilen Granül', quantity: 100, price: 45, vatRate: 20, vatType: 'excluding', deliveries: [{ id: 'd1', date: '2026-12-05', quantity: 20 }] }]
    }
  ],
  cariler: [{ id: 'c1', name: 'Anadolu Polimer A.Ş.' }],
  cariMovements: [
    { id: 'm1', cariId: 'c1', date: '2026-12-01', type: 'Fatura', amount: 50000, currency: '₺', description: 'Alım', direction: 'B' },
    { id: 'm2', cariId: 'c1', date: '2026-12-05', type: 'Ödeme', amount: 20000, currency: '₺', description: 'Havale', direction: 'A' }
  ],
  fasonIsler: [
    {
      id: 'f1', fasonNo: 'FAS-01', productName: 'Kapak Gövde', productCode: 'KG-01',
      quantity: 300, receivedQty: 100, subcontractorId: 'c1', subcontractorName: 'Anadolu Polimer A.Ş.',
      sentDate: '2026-12-01', expectedDate: '2026-12-02', status: 'İŞLEMEDE'
    }
  ],
  quotations: [],
  requisitions: []
};

describe('Phase 4 & 5 — Multi-Provider Open-Source AI & Deterministic BI Engine', () => {
  it('supports multiple open-source local runtimes beyond Ollama', () => {
    const ids = AI_PROVIDER_PRESETS.map(p => p.id);
    assert.deepEqual(ids, ['local_bi', 'ollama', 'llama_cpp', 'vllm', 'openai_compatible']);
  });

  it('routes Turkish business prompts to the correct deterministic domain intent', () => {
    assert.equal(classifyBusinessIntent('Kritik stok durumunu göster'), 'stock_critical');
    assert.equal(classifyBusinessIntent('Açık satınalma siparişleri neler?'), 'orders_open');
    assert.equal(classifyBusinessIntent('Cari bakiye ve borç durumu'), 'cari_balance');
    assert.equal(classifyBusinessIntent('Fason işlerin gecikme raporu'), 'fason_status');
    assert.equal(classifyBusinessIntent('Tedarikçi tekliflerini karşılaştır'), 'quotes_compare');
    assert.equal(classifyBusinessIntent('Genel özet ver'), 'executive_overview');
  });

  it('calculates critical stock shortage factoring incoming orders and emits approval draft', () => {
    const res = analyzeCriticalStock(MOCK_SNAPSHOT.stocks, MOCK_SNAPSHOT.orders);
    // safetyStock=500, onHand=120, incoming=80 -> net shortage=300
    assert.equal(res.table?.rows[0][0], 'PP-100');
    assert.equal(res.table?.rows[0][5], '300');
    assert.equal(res.approval?.actionType, 'CREATE_PURCHASE_REQUEST');
    assert.equal(res.approval?.payload['quantity'], 300);
    assert.equal(res.chart?.type, 'bar');
  });

  it('computes Cari balances, open orders, and Fason remaining quantities deterministically', () => {
    const cari = analyzeCariBalances(MOCK_SNAPSHOT.cariler, MOCK_SNAPSHOT.cariMovements);
    assert.match(cari.content, /30\.000/);
    const ord = analyzeOpenOrders(MOCK_SNAPSHOT.orders, MOCK_SNAPSHOT.cariler);
    assert.equal(ord.table?.rows[0][4], '80');
    const fason = analyzeFasonOperations(MOCK_SNAPSHOT.fasonIsler);
    assert.equal(fason.table?.rows[0][4], '200');
    const exec = runDeterministicBiAnalysis('executive_overview', MOCK_SNAPSHOT, [
      { id: 'a1', fileName: 'teklif.pdf', mimeType: 'application/pdf', sizeBytes: 4096, excerpt: '' }
    ]);
    assert.equal(exec.chart?.type, 'doughnut');
    assert.match(exec.content, /teklif\.pdf/);
  });

  it('verifies Python ai-service supports Ollama, llama.cpp, vLLM and OpenAI-compatible runtimes', () => {
    const cfg = readFileSync(resolve(process.cwd(), 'services/ai-service/config.py'), 'utf8');
    assert.match(cfg, /llama_cpp/);
    assert.match(cfg, /vllm/);
    assert.match(cfg, /openai_compatible/);
    const api = readFileSync(resolve(process.cwd(), 'services/ai-service/api/main.py'), 'utf8');
    assert.match(api, /\/api\/ai\/chat/);
    assert.match(api, /text\/event-stream/);
  });
});
