import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { UnsupportedCurrencyError } from '../currency.utils';
import {
  DEFAULT_DOMAIN_ERROR_MESSAGES,
  DOMAIN_ERROR_CODES,
  DomainError,
  isDomainError,
  toDomainError
} from '../domain-errors.utils';
import { planReceiveStockCommand } from '../receive-stock.command';
import {
  MAX_DISTINCT_RECEIPT_LINES,
  SAFE_TX_WRITE_BUDGET,
  type ReceiveStockCommand
} from '../stock-receipt-command.types';
import {
  InMemoryAtomicStockStore,
  TEST_NOW_ISO,
  TEST_SCOPE_ID,
  makeSyntheticPart
} from './stock-command-harness.utils';

function buildCmd(overrides: Partial<ReceiveStockCommand> = {}): ReceiveStockCommand {
  return {
    receiptId: 'rcpt_synth_001',
    receiptNumber: 'STK-HRK-2026-0001',
    idempotencyKey: 'idem_rcv_001',
    actor: 'operator@test.local',
    inventoryScopeId: TEST_SCOPE_ID,
    nowIso: TEST_NOW_ISO,
    sourceKind: 'PURCHASE_ORDER',
    sourceRefId: 'PO-2026-001',
    description: 'Sentetik mal kabul',
    lines: [
      {
        partId: 'part_1',
        productCode: 'SYN-001',
        quantity: 25,
        unit: 'Adet',
        warehouseId: 'wh_main',
        locationId: 'loc_a1',
        unitCost: 120,
        currency: '₺'
      }
    ],
    ...overrides
  };
}

describe('DomainError Contract (MİM-05)', () => {
  it('provides Turkish user messages for all standard codes and maps UnsupportedCurrencyError', () => {
    for (const code of DOMAIN_ERROR_CODES) {
      assert.ok(DEFAULT_DOMAIN_ERROR_MESSAGES[code].length > 5);
    }
    const mapped = toDomainError(new UnsupportedCurrencyError('GBP'));
    assert.ok(isDomainError(mapped));
    assert.equal(mapped.code, 'UNSUPPORTED_CURRENCY');
    assert.ok(mapped.userMessage.includes('GBP'));
  });
});

describe('ReceiveStock Pure Command (DOĞ-01..04)', () => {
  it('commits receipt, part balance, multi-location stockItems, ledger, and outbox atomically', () => {
    const store = new InMemoryAtomicStockStore([makeSyntheticPart('part_1', 'SYN-001', 10)]);
    const res = store.receive(buildCmd({
      lines: [
        { partId: 'part_1', productCode: 'SYN-001', quantity: 15, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_a1', unitCost: 100, currency: '$' },
        { partId: 'part_1', productCode: 'SYN-001', quantity: 10, unit: 'Adet', warehouseId: 'wh_main', locationId: 'loc_b2', unitCost: 105, currency: 'EUR' }
      ]
    }));

    assert.equal(res.status, 'APPLIED');
    assert.equal(store.parts.get('part_1')?.initialQty, 35);
    assert.equal(store.stockItems.get('si_part_1_loc_a1')?.quantity, 15);
    assert.equal(store.stockItems.get('si_part_1_loc_b2')?.quantity, 10);
    assert.equal(res.ledgerEntries.length, 2);
    assert.equal(res.ledgerEntries[0].previousQty, 10);
    assert.equal(res.ledgerEntries[0].resultingQty, 25);
    assert.equal(res.ledgerEntries[1].previousQty, 25);
    assert.equal(res.ledgerEntries[1].resultingQty, 35);
    assert.equal(res.ledgerEntries[0]['unit'], 'Adet');
    assert.equal(res.outboxEvents.length, 2);
    assert.equal(res.outboxEvents[0].eventType, 'StockReceived');
    assert.equal(res.outboxEvents[0].payload['currency'], 'USD');
    assert.equal(res.outboxEvents[1].payload['currency'], 'EUR');
  });

  it('replays identical idempotencyKey+payload with zero writes and rejects changed payload with IDEMPOTENCY_CONFLICT', () => {
    const store = new InMemoryAtomicStockStore([makeSyntheticPart('part_1', 'SYN-001', 5)]);
    const first = store.receive(buildCmd());
    assert.equal(first.status, 'APPLIED');
    assert.equal(store.parts.get('part_1')?.initialQty, 30);

    const replay = store.receive(buildCmd());
    assert.equal(replay.status, 'IDEMPOTENT_REPLAY');
    assert.equal(replay.receipt.id, first.receipt.id);
    assert.equal(replay.writeOps.length, 0);
    assert.equal(store.parts.get('part_1')?.initialQty, 30);

    assert.throws(
      () => store.receive(buildCmd({ lines: [{ ...buildCmd().lines[0], quantity: 99 }] })),
      (err: unknown) => err instanceof DomainError && err.code === 'IDEMPOTENCY_CONFLICT'
    );
    assert.equal(store.parts.get('part_1')?.initialQty, 30);
  });

  it('rejects unsupported currency, legacy scope mutation, missing actor, and stale optimistic version', () => {
    const store = new InMemoryAtomicStockStore([
      makeSyntheticPart('part_1', 'SYN-001', 10, { version: 2 }),
      makeSyntheticPart('part_legacy', 'SYN-OLD', 50, { inventoryScopeId: 'scope_legacy_2025' })
    ]);

    assert.throws(
      () => store.receive(buildCmd({ lines: [{ ...buildCmd().lines[0], currency: 'GBP' }] })),
      (err: unknown) => err instanceof DomainError && err.code === 'UNSUPPORTED_CURRENCY'
    );
    assert.throws(
      () => store.receive(buildCmd({ lines: [{ ...buildCmd().lines[0], partId: 'part_legacy', productCode: 'SYN-OLD' }] })),
      (err: unknown) => err instanceof DomainError && err.code === 'SCOPE_VIOLATION'
    );
    assert.throws(
      () => store.receive(buildCmd({ actor: '   ' })),
      (err: unknown) => err instanceof DomainError && err.code === 'UNAUTHORIZED'
    );
    assert.throws(
      () => store.receive(buildCmd({ expectedPartVersions: { part_1: 1 } })),
      (err: unknown) => err instanceof DomainError && err.code === 'VERSION_CONFLICT'
    );
    assert.equal(store.parts.get('part_legacy')?.initialQty, 50);
  });

  it('enforces real Firestore transaction write budget on large receipts (112 lines pass, 113 lines fail)', () => {
    const totalParts = MAX_DISTINCT_RECEIPT_LINES + 1;
    const parts = Array.from({ length: totalParts }, (_, i) => makeSyntheticPart(`p_${i}`, `SYN-${i}`, 0));
    const store = new InMemoryAtomicStockStore(parts);

    const okLines = parts.slice(0, MAX_DISTINCT_RECEIPT_LINES).map((p, i) => ({
      partId: p.id, productCode: p.productCode, quantity: 1, unit: 'Adet', warehouseId: 'wh_main', locationId: `loc_${i}`
    }));
    const okPlan = planReceiveStockCommand(buildCmd({ receiptId: 'rcpt_max', idempotencyKey: 'idem_max', lines: okLines }), store.snapshot());
    assert.equal(okPlan.estimatedWriteOps, SAFE_TX_WRITE_BUDGET);

    const overflowLines = parts.map((p, i) => ({
      partId: p.id, productCode: p.productCode, quantity: 1, unit: 'Adet', warehouseId: 'wh_main', locationId: `loc_${i}`
    }));
    assert.throws(
      () => planReceiveStockCommand(buildCmd({ receiptId: 'rcpt_over', idempotencyKey: 'idem_over', lines: overflowLines }), store.snapshot()),
      (err: unknown) => err instanceof DomainError && err.code === 'TRANSACTION_LIMIT_EXCEEDED' && Number(err.details?.['estimatedWriteOps']) === 454
    );
  });

  it('rolls back cleanly on partial write failure and preserves balance = ledger sum invariant across 20 receipts', () => {
    const store = new InMemoryAtomicStockStore([makeSyntheticPart('part_1', 'SYN-001', 0)]);
    assert.throws(() => store.receive(buildCmd({ receiptId: 'rcpt_fail', idempotencyKey: 'idem_fail' }), 2), /SIMULATED_PARTIAL_WRITE_FAILURE/);
    assert.equal(store.parts.get('part_1')?.initialQty, 0);
    assert.equal(store.receipts.size, 0);
    assert.equal(store.ledger.size, 0);
    assert.equal(store.outbox.size, 0);

    for (let i = 1; i <= 20; i++) {
      store.receive(buildCmd({
        receiptId: `rcpt_p_${i}`, receiptNumber: `STK-HRK-2026-${String(i).padStart(4, '0')}`,
        idempotencyKey: `idem_p_${i}`,
        lines: [{ partId: 'part_1', productCode: 'SYN-001', quantity: i, unit: 'Adet', warehouseId: 'wh_main', locationId: i % 2 === 0 ? 'loc_a1' : 'loc_b2' }]
      }));
    }
    const ledgerSum = Array.from(store.ledger.values()).reduce((sum, e) => sum + e.quantityDelta, 0);
    const locSum = Array.from(store.stockItems.values()).reduce((sum, s) => sum + s.quantity, 0);
    assert.equal(store.parts.get('part_1')?.initialQty, 210);
    assert.equal(ledgerSum, 210);
    assert.equal(locSum, 210);
  });
});
