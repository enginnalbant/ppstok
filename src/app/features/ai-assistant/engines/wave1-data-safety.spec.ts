import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { IntegrationOutboxEvent } from '../../../models';
import { buildApprovalIdempotencyKey, createRequisitionFromPayload } from './gateway-rag-storage.utils';
import { computeEventTransition } from './outbox-sync.engine';

describe('Wave 1 — Critical Data Safety Fixes', () => {
  it('generates collision-resistant unique requisition IDs across rapid calls', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const req = createRequisitionFromPayload('req_ai', 'tester', 'Normal', 'note', { productCode: 'PP1', quantity: 5 }, 'Title');
      assert.ok(req.id.startsWith('req_ai_'));
      ids.add(req.id);
    }
    assert.equal(ids.size, 100);
  });

  it('produces deterministic idempotency keys per proposal, action, and scope', () => {
    const k1 = buildApprovalIdempotencyKey('prop_1', 'CREATE_PURCHASE_REQUEST', 'scope_a');
    const k2 = buildApprovalIdempotencyKey('prop_1', 'CREATE_PURCHASE_REQUEST', 'scope_a');
    const k3 = buildApprovalIdempotencyKey('prop_1', 'CREATE_PURCHASE_REQUEST', 'scope_b');
    assert.equal(k1, k2);
    assert.notEqual(k1, k3);
  });

  it('marks remote Graph API failure as FAILED/DEAD_LETTER and never PUBLISHED', () => {
    const ev: IntegrationOutboxEvent = {
      id: 'ob_1', eventId: 'evt_1', eventType: 'StockAdjusted', aggregateType: 'StockMovement',
      aggregateId: 'agg_1', sourceSystem: 'CORE_FIRESTORE', sourceVersion: 1,
      idempotencyKey: 'idem_1', correlationId: 'corr_1', actor: 'tester',
      payload: {}, occurredAt: '2026-12-21T10:00:00Z',
      processingStatus: 'PENDING', attemptCount: 0, publishedAt: null, lastError: null
    };
    const seen = new Set<string>();
    const failed = computeEventTransition(ev, seen, 'Graph API request failed');
    assert.equal(failed.nextStatus, 'FAILED');
    assert.equal(failed.outcome, 'FAILED');
    assert.equal(failed.publishedAt, null);
    assert.equal(seen.has(ev.eventId), false);
  });
});
