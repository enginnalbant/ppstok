import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { InventoryLedgerEntry, StockItem, StockReceipt, StokKarti } from '../../models';
import {
  evaluateFasonVariance,
  isAutomationTierAllowed,
  normalizeTurkishProductText
} from './core-domain-policies.utils';
import { buildExtendedInventoryReconciliationReport } from './inventory-reconciliation-extended.utils';
import { canDeactivateLocation, validateLocationTree } from './location-governance.utils';

describe('Core Domain Specs 01–11 Invariants & Guardrails', () => {
  it('detects cross-scope refs, missing ledger refs, duplicate idempotency keys & unit errors (Spec 01)', () => {
    const parts: StokKarti[] = [
      { id: 'p1', productCode: 'SAC-5', productName: 'Sac 5mm', unit: 'kg', initialQty: 10, inventoryScopeId: 'scope-a' } as StokKarti,
      { id: 'p2', productCode: 'BOŞ-U', productName: 'Birimsiz', unit: '   ', initialQty: 0, inventoryScopeId: 'scope-a' } as StokKarti
    ];
    const items: StockItem[] = [
      { id: 'si1', partId: 'p1', productCode: 'SAC-5', productName: 'Sac 5mm', warehouseId: 'w1', locationId: 'l1', quantity: 10, reservedQty: 0, status: 'OK', inventoryScopeId: 'scope-b' } as StockItem
    ];
    const ledger: InventoryLedgerEntry[] = [
      { id: 'led1', partId: 'p1', productCode: 'SAC-5', operationType: 'RECEIVE', quantityDelta: -5, inventoryScopeId: 'scope-b' } as InventoryLedgerEntry
    ];
    const receipts: StockReceipt[] = [
      { id: 'r1', receiptNo: 'FIS-1', status: 'COMPLETED', idempotencyKey: 'idem-x', lines: [{ id: 'ln1', productCode: 'SAC-5', ledgerEntryId: '' }] } as unknown as StockReceipt,
      { id: 'r2', receiptNo: 'FIS-2', status: 'COMPLETED', idempotencyKey: 'idem-x', lines: [] } as unknown as StockReceipt
    ];

    const report = buildExtendedInventoryReconciliationReport(parts, items, ledger, receipts);
    const causes = new Set(report.findings.map(f => f.rootCause));
    assert.equal(report.isClean, false);
    assert.equal(causes.has('unsupported_unit_code'), true);
    assert.equal(causes.has('cross_scope_reference'), true);
    assert.equal(causes.has('ledger_quantity_precision_violation'), true);
    assert.equal(causes.has('ledger_missing_source_ref'), true);
    assert.equal(causes.has('duplicate_idempotency_key'), true);
    assert.equal(causes.has('receipt_line_missing_ledger_ref'), true);
  });

  it('validates location tree cycles, duplicate codes, and blocks deactivation with stock (Spec 02)', () => {
    const issues = validateLocationTree([
      { id: 'l1', inventoryScopeId: 's1', warehouseId: 'w1', code: 'A-01', parentLocationId: 'l2' },
      { id: 'l2', inventoryScopeId: 's1', warehouseId: 'w1', code: 'a-01', parentLocationId: 'l1' },
      { id: 'l3', inventoryScopeId: 's1', warehouseId: 'w1', code: 'B-01', parentLocationId: 'missing' }
    ]);
    const codes = new Set(issues.map(i => i.code));
    assert.equal(codes.has('DUPLICATE_LOCATION_CODE'), true);
    assert.equal(codes.has('LOCATION_TREE_CYCLE'), true);
    assert.equal(codes.has('MISSING_PARENT_LOCATION'), true);

    const blocked = canDeactivateLocation('l1', [{ locationId: 'l1', quantity: 3, reservedQty: 1 } as StockItem]);
    assert.equal(blocked.allowed, false);
    assert.match(blocked.reason || '', /pasife alınamaz/);

    const ok = canDeactivateLocation('l1', [{ locationId: 'l1', quantity: 0, reservedQty: 0 } as StockItem]);
    assert.equal(ok.allowed, true);
  });

  it('normalizes Turkish product names while preserving technical dimensions (Spec 03)', () => {
    assert.equal(normalizeTurkishProductText('İnox Vida 15 mm, BOMBE BAŞLI!'), 'inox vida 15mm bombe başlı');
    assert.equal(normalizeTurkishProductText('Boru 20-MM / Çelik'), 'boru 20mm / çelik');
  });

  it('blocks silent close on out-of-tolerance Fason loss (Spec 08)', () => {
    const bad = evaluateFasonVariance({ inputQty: 100, expectedOutputQty: 100, actualOutputQty: 90, scrapQty: 2, lossTolerancePct: 2 });
    assert.equal(bad.withinTolerance, false);
    assert.equal(bad.canCloseSilently, false);
    assert.equal(bad.unexplainedLoss, 8);

    const good = evaluateFasonVariance({ inputQty: 100, expectedOutputQty: 100, actualOutputQty: 96, scrapQty: 3, lossTolerancePct: 2 });
    assert.equal(good.withinTolerance, true);
    assert.equal(good.canCloseSilently, true);
  });

  it('forbids Tier 3 autonomous execution for sensitive stock/money/approval actions (Spec 09)', () => {
    assert.equal(isAutomationTierAllowed(3, 'STOCK_ADJUSTMENT').allowed, false);
    assert.equal(isAutomationTierAllowed(3, 'PAYMENT_POSTING').allowed, false);
    assert.equal(isAutomationTierAllowed(3, 'SUPPLIER_APPROVAL').allowed, false);
    assert.equal(isAutomationTierAllowed(3, 'FINANCIAL_CHANGE').allowed, false);
    assert.equal(isAutomationTierAllowed(2, 'DRAFT_REORDER_SUGGESTION').allowed, true);
    assert.equal(isAutomationTierAllowed(3, 'LOW_STOCK_ALERT').allowed, true);
  });
});
