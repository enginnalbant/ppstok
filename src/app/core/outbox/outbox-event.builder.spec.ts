import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  DATA_OWNERSHIP_REGISTRY,
  getOwnershipContract,
  OUTBOX_EVENT_TYPES,
  OUTBOX_FIELD_LIMITS
} from '../../models';
import {
  buildOutboxEvent,
  createOutboxWriteOp,
  mapInventoryOperationToOutboxType,
  sanitizeOutboxId,
  validateOutboxEvent
} from './outbox-event.builder';

function extractCollectionList(source: string, constName: string): string[] {
  const match = source.match(new RegExp(`export const ${constName} = \\[([\\s\\S]*?)\\] as const;`));
  assert.ok(match, `Could not find ${constName} in firestore-helpers.ts`);
  return [...match[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
}

describe('Phase 1 — Data Ownership Registry', () => {
  it('maps every legacy and inventory-engine collection plus integrationOutbox to Core SoT', () => {
    const helpersSrc = readFileSync(resolve(process.cwd(), 'src/app/core/database/firestore-helpers.ts'), 'utf8');
    const expected = [
      ...extractCollectionList(helpersSrc, 'ALL_COLLECTIONS'),
      ...extractCollectionList(helpersSrc, 'INVENTORY_ENGINE_COLLECTIONS'),
      'integrationOutbox'
    ];
    for (const col of expected) {
      const contract = getOwnershipContract(col);
      assert.ok(contract, `Missing ownership contract for collection: ${col}`);
      assert.equal(contract.sourceOfTruth, 'core');
    }
    assert.equal(DATA_OWNERSHIP_REGISTRY.length, expected.length);
  });

  it('marks ledger and outbox collections as appendOnly', () => {
    assert.equal(getOwnershipContract('inventoryLedger')?.appendOnly, true);
    assert.equal(getOwnershipContract('integrationOutbox')?.appendOnly, true);
    assert.equal(getOwnershipContract('cariHareketleri')?.appendOnly, true);
  });
});

describe('Phase 2 — Transactional Outbox Builder & Validator', () => {
  it('defines all 21 canonical domain event types from Guide §5.2', () => {
    assert.equal(OUTBOX_EVENT_TYPES.length, 21);
    assert.ok(OUTBOX_EVENT_TYPES.includes('StockReceived'));
    assert.ok(OUTBOX_EVENT_TYPES.includes('PurchaseOrderApproved'));
    assert.ok(OUTBOX_EVENT_TYPES.includes('SubcontractMaterialSent'));
    assert.ok(OUTBOX_EVENT_TYPES.includes('PaymentReversed'));
  });

  it('maps all inventory operations to canonical outbox event types', () => {
    assert.equal(mapInventoryOperationToOutboxType('RECEIVE'), 'StockReceived');
    assert.equal(mapInventoryOperationToOutboxType('ISSUE'), 'StockIssued');
    assert.equal(mapInventoryOperationToOutboxType('TRANSFER'), 'StockTransferred');
    assert.equal(mapInventoryOperationToOutboxType('RESERVE'), 'StockReserved');
    assert.equal(mapInventoryOperationToOutboxType('RELEASE_RESERVE'), 'StockReleased');
    assert.equal(mapInventoryOperationToOutboxType('ADJUST'), 'StockAdjusted');
    assert.equal(mapInventoryOperationToOutboxType('RECONCILE'), 'StockAdjusted');
  });

  it('builds a valid, blueprint-compliant atomic write op with deterministic idempotency', () => {
    const op = createOutboxWriteOp({
      eventType: 'StockReceived',
      aggregateType: 'StockMovement',
      aggregateId: 'led_1001',
      idempotencyKey: 'tx-key-2026-001',
      correlationId: 'tx_1001',
      actor: 'Depo Sorumlusu',
      occurredAt: '2026-12-09T12:00:00.000Z',
      payload: { productCode: 'PP-001', quantityDelta: 50 }
    });

    assert.equal(op.colName, 'integrationOutbox');
    assert.equal(op.id, 'outbox_StockReceived_tx-key-2026-001');
    const data = op.data as Record<string, unknown>;
    assert.equal(data['processingStatus'], 'PENDING');
    assert.equal(data['attemptCount'], 0);
    assert.equal(data['sourceSystem'], 'CORE_FIRESTORE');
  });

  it('sanitizes unsafe ID characters and truncates to blueprint maxLength', () => {
    const raw = `bad/id with spaces!@${'x'.repeat(200)}`;
    const sanitized = sanitizeOutboxId(raw, OUTBOX_FIELD_LIMITS.idMaxLen);
    assert.equal(sanitized.length, OUTBOX_FIELD_LIMITS.idMaxLen);
    assert.match(sanitized, /^[a-zA-Z0-9_\-.]+$/);
  });

  it('rejects dirty payloads violating blueprint invariants', () => {
    const ev = buildOutboxEvent({
      eventType: 'PaymentRecorded',
      aggregateType: 'Payment',
      aggregateId: 'pay_99',
      actor: 'Finans',
      payload: { amount: 20000 }
    });
    assert.equal(validateOutboxEvent(ev).valid, true);

    const dirty = {
      ...ev,
      eventId: 'mismatch',
      attemptCount: 99,
      lastError: 'e'.repeat(600)
    };
    const res = validateOutboxEvent(dirty);
    assert.equal(res.valid, false);
    assert.ok(res.errors.length >= 3);
  });
});
