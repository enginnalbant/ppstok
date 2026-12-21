import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DomainError } from '../domain-errors.utils';
import type { ReceiveStockCommand, ReverseStockReceiptCommand } from '../stock-receipt-command.types';
import {
  InMemoryAtomicStockStore,
  TEST_NOW_ISO,
  TEST_SCOPE_ID,
  makeSyntheticPart,
  makeSyntheticStockItem
} from './stock-command-harness.utils';

function seedReceipt(store: InMemoryAtomicStockStore, overrides: Partial<ReceiveStockCommand> = {}) {
  return store.receive({
    receiptId: 'rcpt_orig_001',
    receiptNumber: 'STK-HRK-2026-0010',
    idempotencyKey: 'idem_orig_001',
    actor: 'receiver@test.local',
    inventoryScopeId: TEST_SCOPE_ID,
    nowIso: TEST_NOW_ISO,
    sourceKind: 'FREE_RECEIPT',
    description: 'İlk giriş',
    lines: [
      { partId: 'part_1', productCode: 'SYN-001', quantity: 20, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1', unitCost: 50 },
      { partId: 'part_1', productCode: 'SYN-001', quantity: 10, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_b2', unitCost: 50 }
    ],
    ...overrides
  });
}

function buildReverseCmd(overrides: Partial<ReverseStockReceiptCommand> = {}): ReverseStockReceiptCommand {
  return {
    originalReceiptId: 'rcpt_orig_001',
    reversalReceiptId: 'rcpt_rev_001',
    reversalReceiptNumber: 'STK-HRK-2026-0011',
    idempotencyKey: 'idem_rev_001',
    actor: 'supervisor@test.local',
    reason: 'Hatalı irsaliye miktarı',
    inventoryScopeId: TEST_SCOPE_ID,
    nowIso: '2026-12-18T11:00:00.000Z',
    ...overrides
  };
}

describe('ReverseStockReceipt Pure Command (Ters Fiş E2E & Concurrency)', () => {
  it('reverses a multi-location receipt without deleting history and restores exact initial balances', () => {
    const part = makeSyntheticPart('part_1', 'SYN-001', 15);
    const store = new InMemoryAtomicStockStore([part], [makeSyntheticStockItem(part, 'wh_main', 'loc_a1', 15)]);
    seedReceipt(store);

    assert.equal(store.parts.get('part_1')?.initialQty, 45);
    assert.equal(store.stockItems.get('si_part_1_loc_a1')?.quantity, 35);
    assert.equal(store.stockItems.get('si_part_1_loc_b2')?.quantity, 10);

    const rev = store.reverse(buildReverseCmd());
    assert.equal(rev.status, 'APPLIED');
    assert.equal(store.parts.get('part_1')?.initialQty, 15);
    assert.equal(store.stockItems.get('si_part_1_loc_a1')?.quantity, 15);
    assert.equal(store.stockItems.get('si_part_1_loc_b2')?.quantity, 0);

    // Original receipt is preserved (never deleted) and marked REVERSED
    const orig = store.receipts.get('rcpt_orig_001');
    assert.equal(orig?.status, 'REVERSED');
    assert.equal(orig?.['reversedByReceiptId'], 'rcpt_rev_001');
    assert.equal(store.receipts.get('rcpt_rev_001')?.movementType, 'Ters Fiş');
    assert.equal(store.ledger.size, 4);
    assert.equal(rev.outboxEvents.length, 2);
    assert.equal(rev.outboxEvents[0].eventType, 'StockIssued');
    assert.equal(rev.outboxEvents[0].payload['reversalOfReceiptId'], 'rcpt_orig_001');

    const netLedgerDelta = Array.from(store.ledger.values()).reduce((sum, l) => sum + l.quantityDelta, 0);
    assert.equal(netLedgerDelta, 0);
  });

  it('prevents double reversal with ALREADY_REVERSED while supporting idempotent replay and conflict detection', () => {
    const store = new InMemoryAtomicStockStore([makeSyntheticPart('part_1', 'SYN-001', 0)]);
    seedReceipt(store);
    const firstRev = store.reverse(buildReverseCmd());
    assert.equal(firstRev.status, 'APPLIED');

    // Same idempotency key + same payload -> replay with 0 writes
    const replay = store.reverse(buildReverseCmd());
    assert.equal(replay.status, 'IDEMPOTENT_REPLAY');
    assert.equal(replay.writeOps.length, 0);

    // Same idempotency key + different reason -> IDEMPOTENCY_CONFLICT
    assert.throws(
      () => store.reverse(buildReverseCmd({ reason: 'Farklı gerekçe' })),
      (err: unknown) => err instanceof DomainError && err.code === 'IDEMPOTENCY_CONFLICT'
    );

    // Different idempotency key -> ALREADY_REVERSED
    assert.throws(
      () => store.reverse(buildReverseCmd({ reversalReceiptId: 'rcpt_rev_002', reversalReceiptNumber: 'STK-HRK-2026-0012', idempotencyKey: 'idem_rev_002' })),
      (err: unknown) => err instanceof DomainError && err.code === 'ALREADY_REVERSED'
    );

    // Reversing the reversal receipt itself -> VALIDATION_ERROR
    assert.throws(
      () => store.reverse(buildReverseCmd({ originalReceiptId: 'rcpt_rev_001', reversalReceiptId: 'rcpt_rev_003', idempotencyKey: 'idem_rev_003' })),
      (err: unknown) => err instanceof DomainError && err.code === 'VALIDATION_ERROR'
    );
    assert.equal(store.parts.get('part_1')?.initialQty, 0);
  });

  it('blocks reversal when stock was already consumed or reserved (INSUFFICIENT_STOCK)', () => {
    const store = new InMemoryAtomicStockStore([makeSyntheticPart('part_1', 'SYN-001', 0)]);
    seedReceipt(store);

    // Reserve 5 units at loc_b2 (loc_b2 has 10; reversing 10 would violate reservedQty = 5)
    const locB = store.stockItems.get('si_part_1_loc_b2')!;
    store.stockItems.set(locB.id, { ...locB, reservedQty: 5 });

    assert.throws(
      () => store.reverse(buildReverseCmd()),
      (err: unknown) => err instanceof DomainError && err.code === 'INSUFFICIENT_STOCK'
    );
    // Zero partial mutation
    assert.equal(store.receipts.get('rcpt_orig_001')?.status, 'COMPLETED');
    assert.equal(store.parts.get('part_1')?.initialQty, 30);
    assert.equal(store.stockItems.get('si_part_1_loc_a1')?.quantity, 20);
  });

  it('handles parallel reversal race safely and rolls back on mid-transaction partial write failure', () => {
    const store = new InMemoryAtomicStockStore([makeSyntheticPart('part_1', 'SYN-001', 0)]);
    seedReceipt(store);

    // Simulated partial write failure leaves original receipt COMPLETED and balances untouched
    assert.throws(() => store.reverse(buildReverseCmd(), 3), /SIMULATED_PARTIAL_WRITE_FAILURE/);
    assert.equal(store.receipts.get('rcpt_orig_001')?.status, 'COMPLETED');
    assert.equal(store.parts.get('part_1')?.initialQty, 30);

    // Two concurrent requests read version=1 before either commits
    const observedVersion = Number(store.parts.get('part_1')?.['version'] ?? 0);
    const outcomes: string[] = [];
    const concurrentReqs = [
      buildReverseCmd({ reversalReceiptId: 'rcpt_race_1', idempotencyKey: 'idem_race_1', expectedPartVersions: { part_1: observedVersion } }),
      buildReverseCmd({ reversalReceiptId: 'rcpt_race_2', idempotencyKey: 'idem_race_2', expectedPartVersions: { part_1: observedVersion } })
    ];
    for (const req of concurrentReqs) {
      try {
        outcomes.push(store.reverse(req).status);
      } catch (err) {
        outcomes.push(err instanceof DomainError ? err.code : 'UNKNOWN');
      }
    }
    assert.deepEqual(outcomes, ['APPLIED', 'ALREADY_REVERSED']);
    assert.equal(store.parts.get('part_1')?.initialQty, 0);
    assert.equal(Array.from(store.ledger.values()).reduce((s, l) => s + l.quantityDelta, 0), 0);
  });
});
