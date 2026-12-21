import {
  OUTBOX_ENVELOPE_VERSION,
  type IntegrationOutboxEvent,
  type OutboxAggregateType,
  type OutboxEventType
} from '../../models';
import { validateOutboxEvent } from './outbox-event.builder';

export interface CanonicalBridgeEnvelope {
  event_version: number;
  event_id: string;
  event_type: OutboxEventType;
  aggregate_type: OutboxAggregateType;
  aggregate_id: string;
  source_system: 'CORE_FIRESTORE' | 'CORE_POSTGRES';
  source_version: number;
  idempotency_key: string;
  correlation_id: string;
  actor: string;
  payload: Record<string, unknown>;
  occurred_at: string;
}

export type MonotonicDecision = 'APPLY' | 'STALE_SKIP';

export function evaluateMonotonicVersion(
  currentVersion: number | null | undefined,
  incomingVersion: number
): MonotonicDecision {
  if (!Number.isInteger(incomingVersion) || incomingVersion < 1) {
    throw new Error(`Invalid incoming sourceVersion: ${incomingVersion}`);
  }
  if (currentVersion === null || currentVersion === undefined) {
    return 'APPLY';
  }
  return incomingVersion > currentVersion ? 'APPLY' : 'STALE_SKIP';
}

export function computeExponentialBackoffSeconds(
  attemptCount: number,
  baseSeconds = 2,
  maxSeconds = 300
): number {
  const safeAttempt = Math.max(1, Math.floor(attemptCount));
  const raw = baseSeconds * Math.pow(2, safeAttempt - 1);
  return Math.min(maxSeconds, Math.max(baseSeconds, raw));
}

export function computeNextAttemptIso(
  nowIso: string,
  attemptCount: number,
  baseSeconds = 2,
  maxSeconds = 300
): string {
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(nowMs)) {
    throw new Error(`Invalid ISO timestamp: ${nowIso}`);
  }
  const delayMs = computeExponentialBackoffSeconds(attemptCount, baseSeconds, maxSeconds) * 1000;
  return new Date(nowMs + delayMs).toISOString();
}

export function toCanonicalBridgeEnvelope(event: IntegrationOutboxEvent): CanonicalBridgeEnvelope {
  const check = validateOutboxEvent(event);
  if (!check.valid) {
    throw new Error(`Invalid outbox event for bridge: ${check.errors.join(', ')}`);
  }
  const rawPayload = event.payload ?? {};
  const normalizedPayload: Record<string, unknown> = { ...rawPayload };
  if (event.eventType.startsWith('Stock')) {
    const qty = Number(
      rawPayload['movementQty'] ?? rawPayload['quantityDelta'] ?? rawPayload['quantity'] ?? 0
    );
    if (Number.isFinite(qty) && normalizedPayload['quantity'] === undefined) {
      normalizedPayload['quantity'] = Math.abs(qty);
    }
  }
  return {
    event_version: event.eventVersion ?? OUTBOX_ENVELOPE_VERSION,
    event_id: event.eventId,
    event_type: event.eventType,
    aggregate_type: event.aggregateType,
    aggregate_id: event.aggregateId,
    source_system: event.sourceSystem,
    source_version: event.sourceVersion,
    idempotency_key: event.idempotencyKey,
    correlation_id: event.correlationId,
    actor: event.actor,
    payload: normalizedPayload,
    occurred_at: event.occurredAt
  };
}
