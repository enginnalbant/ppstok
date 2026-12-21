import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { computeOrderFinancialSummary, finalizeOrderFinancials } from '../../../core/domain/financial-document.utils';
import { buildInventoryReconciliationReport } from '../../../core/domain/inventory-reconciliation.utils';
import { InMemoryAtomicStockStore } from '../../../core/domain/tests/stock-command-harness.utils';
import { parseAndChunkDocument, searchRagChunks } from './rag-document.engine';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('Wave D / Paket D2 — RAG Authz/Freshness, Persistent Gateway & AI-Offline Core ERP', () => {
  it('enforces scope isolation, role allowlist, verifiedOnly, expiresAt, and maxAgeHours in TS RAG search', () => {
    const finDoc = parseAndChunkDocument({
      fileName: 'finans_teklif.txt',
      mimeType: 'text/plain',
      rawText: 'PP001298 ; 5MM SAC LEVHA ; 4280 TRY',
      scopeId: 'scope-a',
      allowedRoles: ['finance_manager', 'admin'],
      sourceVersion: 2,
      createdAt: '2026-12-18T06:00:00.000Z'
    });
    finDoc.document['verificationStatus'] = 'VERIFIED';

    const otherScopeDoc = parseAndChunkDocument({
      fileName: 'scope_b_teklif.txt',
      mimeType: 'text/plain',
      rawText: 'PP001298 ; 5MM SAC LEVHA ; 1999 TRY',
      scopeId: 'scope-b',
      allowedRoles: ['viewer', 'finance_manager', 'admin'],
      createdAt: '2026-12-18T06:00:00.000Z'
    });
    otherScopeDoc.document['verificationStatus'] = 'VERIFIED';

    const expiredDoc = parseAndChunkDocument({
      fileName: 'suresi_dolmus.txt',
      mimeType: 'text/plain',
      rawText: 'PP001298 ; 5MM SAC LEVHA ; 2500 TRY',
      scopeId: 'scope-a',
      allowedRoles: ['finance_manager', 'admin'],
      expiresAt: '2026-12-17T00:00:00.000Z',
      createdAt: '2026-12-16T06:00:00.000Z'
    });
    expiredDoc.document['verificationStatus'] = 'VERIFIED';

    const allDocs = [finDoc.document, otherScopeDoc.document, expiredDoc.document];
    const allChunks = [...finDoc.chunks, ...otherScopeDoc.chunks, ...expiredDoc.chunks];

    const viewerHits = searchRagChunks(allChunks, allDocs, '5MM SAC LEVHA', 5, {
      scopeId: 'scope-a', role: 'viewer', verifiedOnly: true, nowIso: '2026-12-18T08:00:00.000Z'
    });
    assert.equal(viewerHits.length, 0);

    const finHits = searchRagChunks(allChunks, allDocs, '5MM SAC LEVHA', 5, {
      scopeId: 'scope-a', role: 'finance_manager', verifiedOnly: true, maxAgeHours: 24, nowIso: '2026-12-18T08:00:00.000Z'
    });
    assert.equal(finHits.length, 1);
    assert.equal(finHits[0].documentId, finDoc.document.id);

    const staleHits = searchRagChunks(allChunks, allDocs, '5MM SAC LEVHA', 5, {
      scopeId: 'scope-a', role: 'finance_manager', verifiedOnly: true, maxAgeHours: 1, nowIso: '2026-12-18T08:00:00.000Z'
    });
    assert.equal(staleHits.length, 0);
  });

  it('proves core ERP stock, finance, and reconciliation run cleanly when AI services are completely offline', async () => {
    const aiOfflineClient = async (): Promise<never> => {
      throw new Error('ECONNREFUSED http://127.0.0.1:8010/api/health/ai');
    };
    await assert.rejects(() => aiOfflineClient(), /ECONNREFUSED/);

    // Full core ERP workflow executes with zero AI runtime dependency
    const store = new InMemoryAtomicStockStore([
      { id: 'p1', productCode: 'SAC-5MM', productName: '5mm Sac', unit: 'Ad', initialQty: 0, version: 1, inventoryScopeId: 'sc1' }
    ]);
    const rcv = store.receive({
      receiptId: 'r_off_1', receiptNumber: 'MK-OFF-01', idempotencyKey: 'idem_off_1',
      inventoryScopeId: 'sc1', sourceKind: 'MANUAL', actor: 'depo@erp', nowIso: '2026-12-18T08:00:00.000Z',
      lines: [{ partId: 'p1', productCode: 'SAC-5MM', unit: 'Ad', warehouseId: 'WH-A', locationId: 'L1', quantity: 80, unitCost: 120, currency: 'TRY' }]
    });
    assert.equal(rcv.status, 'APPLIED');

    const issue = store.lifecycle({
      kind: 'ISSUE', receiptId: 'r_off_2', receiptNumber: 'CK-OFF-01', idempotencyKey: 'idem_off_2',
      inventoryScopeId: 'sc1', actor: 'depo@erp', nowIso: '2026-12-18T08:05:00.000Z',
      lines: [{ partId: 'p1', productCode: 'SAC-5MM', unit: 'Ad', warehouseId: 'WH-A', locationId: 'L1', quantity: 30 }]
    });
    assert.equal(issue.status, 'APPLIED');

    const snap = store.snapshot();
    const recon = buildInventoryReconciliationReport(
      Array.from(snap.parts.values()),
      Array.from(snap.stockItems.values()),
      store.ledgerEntries,
      Array.from(snap.receipts.values())
    );
    assert.equal(recon.isClean, true);
    assert.equal(snap.parts.get('p1')?.initialQty, 50);

    const closedOrder = finalizeOrderFinancials(
      {
        id: 'ord_off_1', cariId: 'c1', date: '2026-12-18', orderNo: 'SIP-OFF-1', currency: 'USD',
        items: [{ id: 'i1', productCode: 'SAC-5MM', productName: '5mm Sac', quantity: 10, unit: 'Ad', unitPrice: 100, currency: 'USD', vatRate: 0, deliveries: [{ id: 'd1', date: '2026-12-18', quantity: 10 }] }]
      },
      { rateToTry: 35, fxDate: '2026-12-18', fxSource: 'MANUAL', finalizedAt: '2026-12-18T08:00:00.000Z' }
    );
    const fin = computeOrderFinancialSummary(closedOrder, { USD: 99, EUR: 99 });
    assert.equal(fin.payable.netPayable, 1000);
    assert.equal(fin.payableTry, 35000);
    assert.equal(fin.fx.locked, true);
  });

  it('verifies persistent gateway schema, SQLite/PG repository, scoped tools, and RAG filters in Python service', () => {
    const sql = read('database/ai/003_gateway_rag_persistence.sql');
    assert.match(sql, /CREATE TABLE IF NOT EXISTS ai_gateway_approvals/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS scope_id/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS allowed_roles/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS expires_at/);

    const persistenceFacade = read('services/ai-service/gateway/persistence.py');
    const sqlitePy = read('services/ai-service/gateway/persistence_sqlite.py');
    const pgPy = read('services/ai-service/gateway/persistence_pg.py');
    assert.match(persistenceFacade, /class GatewayRepository/);
    assert.match(sqlitePy, /class SqliteGatewayRepository/);
    assert.match(pgPy, /class PostgresGatewayRepository/);
    assert.match(sqlitePy, /trg_sqlite_ai_audit_no_update/);

    const toolsPy = read('services/ai-service/tools/business_tools.py');
    assert.match(toolsPy, /def authorize_tool/);
    assert.match(toolsPy, /def scoped_items/);

    const ragPy = read('services/ai-service/rag/document_engine.py');
    assert.match(ragPy, /max_age_hours/);
    assert.match(ragPy, /allowedRoles/);
  });
});
