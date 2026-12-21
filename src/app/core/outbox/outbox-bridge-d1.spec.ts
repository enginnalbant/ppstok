import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { OUTBOX_ENVELOPE_VERSION } from '../../models';
import { planReceiveStockCommand } from '../domain/receive-stock.command';
import { planStockLifecycleCommand } from '../domain/stock-lifecycle.command';
import { InMemoryAtomicStockStore } from '../domain/tests/stock-command-harness.utils';
import {
  computeExponentialBackoffSeconds,
  computeNextAttemptIso,
  evaluateMonotonicVersion,
  toCanonicalBridgeEnvelope
} from './outbox-bridge-envelope.utils';
import { buildOutboxEvent, validateOutboxEvent } from './outbox-event.builder';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('Wave D / Paket D1 — Versioned Outbox Envelope & Bridge Hardening', () => {
  it('stamps eventVersion=1 on buildOutboxEvent and rejects invalid versions/payloads', () => {
    const ev = buildOutboxEvent({
      eventType: 'StockReceived',
      aggregateType: 'StockMovement',
      aggregateId: 'led_d1_1',
      actor: 'depo@demo',
      sourceVersion: 3,
      payload: { partId: 'p1', productCode: 'M10', quantityDelta: 20 }
    });
    assert.equal(ev.eventVersion, OUTBOX_ENVELOPE_VERSION);
    assert.equal(validateOutboxEvent(ev).valid, true);

    assert.equal(validateOutboxEvent({ ...ev, eventVersion: 99 }).valid, false);
    assert.equal(validateOutboxEvent({ ...ev, sourceVersion: 0 }).valid, false);
    assert.equal(validateOutboxEvent({ ...ev, payload: [] as unknown as Record<string, unknown> }).valid, false);
  });

  it('serializes C1/C2 stock commands into canonical snake_case bridge envelopes with monotonic & backoff helpers', () => {
    const store = new InMemoryAtomicStockStore([
      { id: 'p1', productCode: 'SAC-5MM', productName: '5mm Sac', unit: 'Ad', initialQty: 0, version: 1, inventoryScopeId: 'sc1' }
    ]);
    const rcv = planReceiveStockCommand({
      receiptId: 'r_d1_1', receiptNumber: 'MK-D1-01', idempotencyKey: 'idem_d1_rcv',
      inventoryScopeId: 'sc1', sourceKind: 'MANUAL', actor: 'op@demo', nowIso: '2026-12-18T08:00:00.000Z',
      lines: [{ partId: 'p1', productCode: 'SAC-5MM', unit: 'Ad', warehouseId: 'WH-A', locationId: 'L1', quantity: 50, unitCost: 10, currency: 'TRY' }]
    }, store.snapshot());
    assert.equal(rcv.status, 'APPLIED');
    store.receive({
      receiptId: 'r_d1_1', receiptNumber: 'MK-D1-01', idempotencyKey: 'idem_d1_rcv',
      inventoryScopeId: 'sc1', sourceKind: 'MANUAL', actor: 'op@demo', nowIso: '2026-12-18T08:00:00.000Z',
      lines: [{ partId: 'p1', productCode: 'SAC-5MM', unit: 'Ad', warehouseId: 'WH-A', locationId: 'L1', quantity: 50, unitCost: 10, currency: 'TRY' }]
    });

    const tr = planStockLifecycleCommand({
      kind: 'TRANSFER', receiptId: 'r_d1_2', receiptNumber: 'TR-D1-01', idempotencyKey: 'idem_d1_tr',
      inventoryScopeId: 'sc1', actor: 'op@demo', nowIso: '2026-12-18T08:05:00.000Z',
      lines: [{ partId: 'p1', productCode: 'SAC-5MM', unit: 'Ad', warehouseId: 'WH-A', locationId: 'L1', targetWarehouseId: 'WH-B', targetLocationId: 'L2', quantity: 20 }]
    }, store.snapshot());

    const envRcv = toCanonicalBridgeEnvelope(rcv.outboxEvents[0]);
    const envTr = toCanonicalBridgeEnvelope(tr.outboxEvents[0]);
    assert.equal(envRcv.event_version, 1);
    assert.equal(envRcv.source_version, 2);
    assert.equal(envRcv.payload['quantity'], 50);
    assert.equal(envTr.event_type, 'StockTransferred');
    assert.equal(envTr.source_version, 3);
    assert.equal(envTr.payload['targetWarehouseId'], 'WH-B');

    assert.equal(evaluateMonotonicVersion(null, 1), 'APPLY');
    assert.equal(evaluateMonotonicVersion(2, 3), 'APPLY');
    assert.equal(evaluateMonotonicVersion(3, 3), 'STALE_SKIP');
    assert.equal(evaluateMonotonicVersion(5, 2), 'STALE_SKIP');

    assert.equal(computeExponentialBackoffSeconds(1, 2, 300), 2);
    assert.equal(computeExponentialBackoffSeconds(4, 2, 300), 16);
    assert.equal(computeExponentialBackoffSeconds(10, 2, 300), 300);
    assert.equal(computeNextAttemptIso('2026-12-18T08:00:00.000Z', 3, 2, 300), '2026-12-18T08:00:08.000Z');
  });

  it('verifies PostgreSQL bridge DDL, schema-aligned ai_audit_logs insert, backoff/DLQ, and graph rebuild verification', () => {
    const ddl = read('database/core/002_outbox_bridge_hardening.sql');
    assert.match(ddl, /ADD COLUMN IF NOT EXISTS event_version/);
    assert.match(ddl, /ADD COLUMN IF NOT EXISTS next_attempt_at/);
    assert.match(ddl, /CREATE TABLE IF NOT EXISTS outbox_consumer_receipts/);
    assert.match(ddl, /CREATE TABLE IF NOT EXISTS stock_projection_state/);
    assert.match(ddl, /CREATE TABLE IF NOT EXISTS integration_outbox_dlq/);

    const workerPy = read('services/event-worker/worker.py');
    const workerDbOpsPy = read('services/event-worker/db_ops.py');
    assert.match(workerPy, /next_attempt_at <= %s/);
    assert.match(workerPy, /FOR UPDATE SKIP LOCKED/);
    assert.match(workerDbOpsPy, /INSERT INTO integration_outbox_dlq/);
    assert.match(workerDbOpsPy, /INSERT INTO ai_audit_logs \(\s*user_id, ai_session_id, tool_name, action,/);

    const graphPy = read('services/graph-service/engine/ladybug_store.py');
    assert.match(graphPy, /stale_nodes_skipped/);
    assert.match(graphPy, /def verify_integrity/);
    assert.match(graphPy, /def rebuild_and_verify/);
  });
});
