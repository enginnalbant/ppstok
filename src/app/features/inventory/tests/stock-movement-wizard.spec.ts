import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { InventoryLedgerEntry, StockItem, StockReceipt, StokHareketi, StokKarti } from '../../../models';
import { DEFAULT_INVENTORY_SETTINGS } from '../engines/inventory-defaults.utils';
import { evaluateReceiptDraftLines, extractMaxReceiptSeq, formatReceiptNumber } from '../engines/stock-receipt-eval.utils';
import { mergeStockReceiptsFeed } from '../engines/stock-receipt-feed.utils';
import { buildAtomicReceiptCommit } from '../engines/stock-receipt-planner.utils';
import { parseWizardMarkdownInput } from '../engines/wizard-markdown-parser.utils';
import { computeStockMovementTotals } from '../logic/stock-movement-filter.utils';

const partA: StokKarti = {
  id: 'p_a', productCode: 'ST-101', sku: 'SKU-101', barcode: '869000111',
  productName: 'Civata M8 Paslanmaz', category: 'Bağlantı', unit: 'Adet',
  initialQty: 50, safetyStock: 10, purchasePrice: 12
};
const partB: StokKarti = {
  id: 'p_b', productCode: 'ST-102', sku: 'SKU-102', barcode: '869000222',
  productName: 'Civata M10 Çelik', category: 'Bağlantı', unit: 'Adet',
  initialQty: 8, safetyStock: 5, purchasePrice: 20
};
const catalog = [partA, partB];

describe('Stock Movement Wizard Markdown Batch Parser', () => {
  it('classifies matched, unmatched, ambiguous, duplicate, and invalid quantity lines', () => {
    const md = [
      '# Eklenecekler',
      '- ST-101 x 5',
      '* 869000222 | 3',
      '- ST-101 x 2',
      '1. Civata x 4',
      '- YOK-999 x 1',
      '- ST-101 x 0'
    ].join('\n');
    const rows = parseWizardMarkdownInput(md, catalog);
    assert.equal(rows.filter(r => r.status === 'matched').length, 2);
    assert.equal(rows.filter(r => r.status === 'duplicate').length, 1);
    assert.equal(rows.filter(r => r.status === 'ambiguous').length, 1);
    assert.equal(rows.filter(r => r.status === 'unmatched').length, 1);
    assert.equal(rows.filter(r => r.status === 'invalid_qty').length, 1);
    const ambig = rows.find(r => r.status === 'ambiguous');
    assert.equal(ambig?.candidates.length, 2);
  });
});

describe('Stock Movement Receipt Evaluation & Atomic Commit Engine', () => {
  it('computes Stock In multi-item commit with linked receipt, ledger, stockItems, and outbox ops', () => {
    const liveParts = new Map(catalog.map(p => [p.id, p]));
    const liveSi = new Map<string, StockItem>();
    const commit = buildAtomicReceiptCommit({
      receiptId: 'rc_1', receiptNumber: 'STK-HRK-2026-0001', choice: 'Giriş',
      drafts: [{ part: partA, quantity: 10 }, { part: partB, quantity: 4 }],
      description: 'Tedarikçi teslimatı', idempotencyKey: 'idem_1',
      nowIso: '2026-04-10T10:00:00.000Z', dateOnly: '2026-04-10', displayDateTime: '10.04.2026 13:00',
      liveParts, liveStockItems: liveSi, existingLedger: [], settings: DEFAULT_INVENTORY_SETTINGS,
      defaultWarehouseId: 'wh_1', defaultLocationId: 'loc_1'
    });
    assert.equal(commit.receipt.receiptNumber, 'STK-HRK-2026-0001');
    assert.equal(commit.receipt.itemCount, 2);
    assert.equal(commit.receipt.totalQuantity, 14);
    assert.equal(commit.receipt.warehouseId, null);
    assert.equal(commit.receipt.warehouseDisabled, true);
    assert.equal(commit.receipt.responsiblePersonnelId, null);
    assert.equal(commit.receipt.personnelDisabled, true);
    assert.equal(commit.updatedParts[0].initialQty, 60);
    assert.equal(commit.updatedParts[1].initialQty, 12);
    assert.ok(commit.ops.some(op => op.colName === 'stockReceipts'));
    assert.equal(commit.ops.filter(op => op.colName === 'stokHareketleri').length, 2);
    assert.equal(commit.ops.filter(op => op.colName === 'inventoryLedger').length, 2);
    assert.equal(commit.ops.filter(op => op.colName === 'integrationOutbox').length, 2);
  });

  it('prevents partial multi-item commit on insufficient stock and duplicate idempotency', () => {
    const liveParts = new Map(catalog.map(p => [p.id, p]));
    assert.throws(() => {
      buildAtomicReceiptCommit({
        receiptId: 'rc_fail', receiptNumber: 'STK-HRK-2026-0002', choice: 'Çıkış',
        drafts: [{ part: partA, quantity: 5 }, { part: partB, quantity: 99 }],
        description: '', idempotencyKey: 'idem_fail',
        nowIso: '2026-04-10T10:00:00.000Z', dateOnly: '2026-04-10', displayDateTime: '10.04.2026 13:00',
        liveParts, liveStockItems: new Map(), existingLedger: [], settings: DEFAULT_INVENTORY_SETTINGS,
        defaultWarehouseId: 'wh_1', defaultLocationId: 'loc_1'
      });
    }, /doğrulama|Yetersiz/i);

    const existingLedger: InventoryLedgerEntry[] = [{
      id: 'l1', transactionId: 't1', idempotencyKey: 'idem_dup:line:0:p_a', operationType: 'RECEIVE',
      partId: 'p_a', productCode: 'ST-101', productName: partA.productName,
      quantityDelta: 1, previousQty: 50, resultingQty: 51, timestamp: '2026-04-10T09:00:00.000Z', actor: 'Sistem'
    }];
    assert.throws(() => {
      buildAtomicReceiptCommit({
        receiptId: 'rc_dup', receiptNumber: 'STK-HRK-2026-0003', choice: 'Giriş',
        drafts: [{ part: partA, quantity: 1 }], description: '', idempotencyKey: 'idem_dup',
        nowIso: '2026-04-10T10:00:00.000Z', dateOnly: '2026-04-10', displayDateTime: '10.04.2026 13:00',
        liveParts, liveStockItems: new Map(), existingLedger, settings: DEFAULT_INVENTORY_SETTINGS,
        defaultWarehouseId: 'wh_1', defaultLocationId: 'loc_1'
      });
    }, /Yinelenen/);
  });

  it('handles Düzeltme signed delta, İade deduction rule, and blocks disabled Transfer', () => {
    const adjCommit = buildAtomicReceiptCommit({
      receiptId: 'rc_adj', receiptNumber: 'STK-HRK-2026-0004', choice: 'Düzeltme',
      drafts: [{ part: partA, quantity: 42 }, { part: partB, quantity: 15 }],
      description: 'Sayım', idempotencyKey: 'idem_adj',
      nowIso: '2026-04-10T11:00:00.000Z', dateOnly: '2026-04-10', displayDateTime: '10.04.2026 14:00',
      liveParts: new Map(catalog.map(p => [p.id, p])), liveStockItems: new Map(),
      existingLedger: [], settings: DEFAULT_INVENTORY_SETTINGS,
      defaultWarehouseId: 'wh_1', defaultLocationId: 'loc_1'
    });
    assert.equal(adjCommit.updatedParts[0].initialQty, 42);
    assert.equal(adjCommit.receipt.lines[0].quantityDelta, -8);
    assert.equal(adjCommit.updatedParts[1].initialQty, 15);
    assert.equal(adjCommit.receipt.lines[1].quantityDelta, 7);

    const retEval = evaluateReceiptDraftLines('İade', [{ part: partA, quantity: 10 }], catalog, DEFAULT_INVENTORY_SETTINGS);
    assert.equal(retEval.lines[0].expectedStock, 40);
    assert.equal(retEval.lines[0].direction, 'OUT');

    const totals = computeStockMovementTotals([
      { id: '1', date: '2026-04-10', fisNo: 'F1', type: 'İade', productCode: 'ST-101', productName: 'A', quantity: 5 },
      { id: '2', date: '2026-04-10', fisNo: 'F2', type: 'Düzeltme', productCode: 'ST-101', productName: 'A', quantity: 4, previousQty: 40, resultingQty: 44 }
    ]);
    assert.equal(totals.totalOut, 5);
    assert.equal(totals.totalIn, 4);

    const transferEval = evaluateReceiptDraftLines('Transfer', [{ part: partA, quantity: 2 }], catalog, DEFAULT_INVENTORY_SETTINGS);
    assert.equal(transferEval.canSubmit, false);
  });

  it('generates sequential receipt numbers and merges persisted and legacy receipts', () => {
    const receipts: StockReceipt[] = [{
      id: 'rc_1', receiptNumber: 'STK-HRK-2026-0007', movementType: 'Giriş',
      transactionDate: '2026-04-10T10:00:00Z', displayDateTime: '10.04.2026 13:00',
      description: 'Test', status: 'COMPLETED', warehouseId: null, warehouseDisabled: true,
      responsiblePersonnelId: null, personnelDisabled: true, itemCount: 1, totalQuantity: 5,
      idempotencyKey: 'k', lines: [], createdAt: '2026-04-10T10:00:00Z', createdBy: 'Sistem'
    }];
    const legacyMovements: StokHareketi[] = [{
      id: 'sh_leg', date: '2026-04-09', fisNo: 'FIS-OLD-1', type: 'Çıkış',
      productCode: 'ST-101', productName: partA.productName, quantity: 3
    }];
    assert.equal(extractMaxReceiptSeq(2026, receipts, legacyMovements, [{ id: 'receipt_2026', year: 2026, lastSeq: 9, updatedAt: '' }]), 9);
    assert.equal(formatReceiptNumber(2026, 10), 'STK-HRK-2026-0010');

    const feed = mergeStockReceiptsFeed(receipts, legacyMovements, catalog);
    assert.equal(feed.length, 2);
    assert.equal(feed[0].receiptNumber, 'STK-HRK-2026-0007');
    assert.equal(feed[1].receiptNumber, 'FIS-OLD-1');
  });

  it('removes Suppliers, Purchasing, and Quotations tabs from StoklarTabComponent while preserving core modules', () => {
    const tabSrc = fs.readFileSync(path.resolve('src/app/features/inventory/components/stoklar-tab.component.ts'), 'utf8');
    assert.equal(/id:\s*'(suppliers|purchasing|quotations)'/.test(tabSrc), false);
    assert.ok(tabSrc.includes("id: 'products'") && tabSrc.includes("id: 'movements'") && tabSrc.includes("id: 'receipts'"));
  });
});
