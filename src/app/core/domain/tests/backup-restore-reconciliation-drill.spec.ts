import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import type { InventoryLedgerEntry, StockItem, StockReceipt, StokKarti } from '../../../models';
import { toCanonicalBridgeEnvelope } from '../../outbox/outbox-bridge-envelope.utils';
import { computeOrderFinancialSummary, finalizeOrderFinancials } from '../financial-document.utils';
import { buildInventoryReconciliationReport, summarizeReconciliationReport } from '../inventory-reconciliation.utils';
import { InMemoryAtomicStockStore } from './stock-command-harness.utils';

interface DrillBackupSnapshot {
  version: number;
  createdAt: string;
  parts: StokKarti[];
  stockItems: StockItem[];
  ledgerEntries: InventoryLedgerEntry[];
  receipts: StockReceipt[];
  finalizedOrder: ReturnType<typeof finalizeOrderFinancials>;
}

function checksumSnapshot(payload: DrillBackupSnapshot): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

const EXPECTED_DOCS = [
  'README.md',
  'docs/adr/README.md',
  'docs/adr/0001-data-ownership-and-outbox-bridge.md',
  'docs/adr/0002-atomic-stock-commands-and-reconciliation.md',
  'docs/adr/0003-financial-finalization-and-fx-lock.md',
  'docs/adr/0004-rbac-environment-isolation-and-persistent-ai-gateway.md',
  'docs/domain/STOCK_LIFECYCLE_AND_RECONCILIATION.md',
  'docs/domain/FINANCIAL_DOCUMENTS_AND_CURRENCY.md',
  'docs/runbooks/README.md',
  'docs/runbooks/OUTBOX_DLQ_AND_GRAPH_RECOVERY.md',
  'docs/runbooks/BACKUP_RESTORE_AND_RECONCILIATION_DRILL.md',
  'docs/runbooks/STAGING_SMOKE_AND_ROLLBACK.md'
] as const;

describe('Wave E / Paket E1 — Backup/Restore + Reconciliation Drill & Docs Contract', () => {
  it('executes synthetic backup -> corruption -> restore -> read-only reconciliation drill with SHA-256 parity', () => {
    const store = new InMemoryAtomicStockStore([
      { id: 'syn_p1', productCode: 'SYN-001', productName: 'Sentetik Profil', unit: 'Ad', initialQty: 0, version: 1, inventoryScopeId: 'drill-scope' }
    ]);

    const rcv1 = store.receive({
      receiptId: 'dr_r1', receiptNumber: 'MK-DR-01', idempotencyKey: 'idem_dr_1',
      inventoryScopeId: 'drill-scope', sourceKind: 'MANUAL', actor: 'drill@synthetic', nowIso: '2026-12-18T09:00:00.000Z',
      lines: [{ partId: 'syn_p1', productCode: 'SYN-001', unit: 'Ad', warehouseId: 'WH-1', locationId: 'L-1', quantity: 100, unitCost: 25, currency: 'TRY' }]
    });
    assert.equal(rcv1.status, 'APPLIED');
    const bridgeEnv = toCanonicalBridgeEnvelope(rcv1.outboxEvents[0]);
    assert.equal(bridgeEnv.event_version, 1);

    store.lifecycle({
      kind: 'RESERVE', receiptId: 'dr_r2', receiptNumber: 'RZ-DR-01', idempotencyKey: 'idem_dr_2',
      inventoryScopeId: 'drill-scope', actor: 'drill@synthetic', nowIso: '2026-12-18T09:02:00.000Z',
      lines: [{ partId: 'syn_p1', productCode: 'SYN-001', unit: 'Ad', warehouseId: 'WH-1', locationId: 'L-1', quantity: 20 }]
    });
    store.lifecycle({
      kind: 'TRANSFER', receiptId: 'dr_r3', receiptNumber: 'TR-DR-01', idempotencyKey: 'idem_dr_3',
      inventoryScopeId: 'drill-scope', actor: 'drill@synthetic', nowIso: '2026-12-18T09:04:00.000Z',
      lines: [{ partId: 'syn_p1', productCode: 'SYN-001', unit: 'Ad', warehouseId: 'WH-1', locationId: 'L-1', targetWarehouseId: 'WH-2', targetLocationId: 'L-2', quantity: 40 }]
    });
    store.lifecycle({
      kind: 'ISSUE', receiptId: 'dr_r4', receiptNumber: 'CK-DR-01', idempotencyKey: 'idem_dr_4',
      inventoryScopeId: 'drill-scope', actor: 'drill@synthetic', nowIso: '2026-12-18T09:06:00.000Z',
      lines: [{ partId: 'syn_p1', productCode: 'SYN-001', unit: 'Ad', warehouseId: 'WH-2', locationId: 'L-2', quantity: 15 }]
    });

    const finalizedOrder = finalizeOrderFinancials(
      {
        id: 'syn_ord_1', cariId: 'syn_c1', date: '2026-12-18', orderNo: 'SIP-DR-01', currency: 'EUR',
        items: [{ id: 'si1', productCode: 'SYN-001', productName: 'Sentetik Profil', quantity: 10, unit: 'Ad', unitPrice: 50, currency: 'EUR', vatRate: 20, deliveries: [{ id: 'sd1', date: '2026-12-18', quantity: 10 }] }]
      },
      { rateToTry: 38.5, fxDate: '2026-12-18', fxSource: 'TCMB', finalizedAt: '2026-12-18T09:10:00.000Z' }
    );

    // 1. Pre-backup reconciliation MUST be 100% clean
    const snap = store.snapshot();
    const backup: DrillBackupSnapshot = {
      version: 1,
      createdAt: '2026-12-18T09:12:00.000Z',
      parts: Array.from(snap.parts.values()),
      stockItems: Array.from(snap.stockItems.values()),
      ledgerEntries: Array.from(store.ledger.values()),
      receipts: Array.from(snap.receipts.values()),
      finalizedOrder
    };
    const preRecon = buildInventoryReconciliationReport(backup.parts, backup.stockItems, backup.ledgerEntries, backup.receipts);
    assert.equal(preRecon.isClean, true);
    assert.equal(summarizeReconciliationReport(preRecon).findingCount, 0);

    // 2. Serialize backup + compute SHA-256
    const serializedBackup = JSON.stringify(backup);
    const expectedSha = checksumSnapshot(backup);

    // 3. Simulate severe drift / corruption on active dataset
    const corruptedParts = backup.parts.map(p => ({ ...p, initialQty: Number(p.initialQty ?? 0) + 77 }));
    const corruptedRecon = buildInventoryReconciliationReport(corruptedParts, backup.stockItems, backup.ledgerEntries, backup.receipts);
    assert.equal(corruptedRecon.isClean, false);
    assert.ok(corruptedRecon.findings.some(f => f.rootCause === 'part_vs_location_balance_mismatch'));
    assert.ok(corruptedRecon.findings.some(f => f.rootCause === 'ledger_vs_part_balance_mismatch'));

    // 4. Restore from verified backup & re-verify SHA-256 + read-only reconciliation + locked FX
    const restored = JSON.parse(serializedBackup) as DrillBackupSnapshot;
    assert.equal(checksumSnapshot(restored), expectedSha);

    const postRecon = buildInventoryReconciliationReport(restored.parts, restored.stockItems, restored.ledgerEntries, restored.receipts);
    assert.equal(postRecon.isClean, true);
    assert.equal(restored.parts[0].initialQty, 85);

    const finSummary = computeOrderFinancialSummary(restored.finalizedOrder, { EUR: 99, USD: 99 });
    assert.equal(finSummary.fx.locked, true);
    assert.equal(finSummary.payable.netPayable, 600);
    assert.equal(finSummary.payableTry, 23100);
  });

  it('verifies all ADR, domain, and runbook documents exist and every relative Markdown link resolves', () => {
    const linkPattern = /\[[^\]]+\]\((\.\.?\/[^)#]+)\)/g;
    let checkedLinks = 0;

    for (const relDoc of EXPECTED_DOCS) {
      const absDoc = resolve(process.cwd(), relDoc);
      assert.equal(existsSync(absDoc), true, `Missing required documentation file: ${relDoc}`);
      const content = readFileSync(absDoc, 'utf8');
      assert.ok(content.trim().length > 150, `Documentation file is unexpectedly short: ${relDoc}`);

      for (const match of content.matchAll(linkPattern)) {
        const target = resolve(dirname(absDoc), match[1]);
        assert.equal(existsSync(target), true, `Broken relative Markdown link in ${relDoc}: ${match[1]}`);
        checkedLinks++;
      }
    }
    assert.ok(checkedLinks >= 15, `Expected >= 15 verified Markdown links, found ${checkedLinks}`);
  });
});
