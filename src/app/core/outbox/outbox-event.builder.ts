import type {
  IntegrationOutboxEvent,
  InventoryOperationType,
  OutboxAggregateType,
  OutboxEventType
} from '../../models';
import {
  OUTBOX_AGGREGATE_TYPES,
  OUTBOX_ENVELOPE_VERSION,
  OUTBOX_EVENT_TYPES,
  OUTBOX_FIELD_LIMITS,
  OUTBOX_STATUSES
} from '../../models';
import type { AtomicWriteOperation } from '../database/firestore-helpers';

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-.]+$/;

export interface BuildOutboxEventInput {
  eventType: OutboxEventType;
  aggregateType: OutboxAggregateType;
  aggregateId: string;
  actor: string;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
  correlationId?: string;
  sourceVersion?: number;
  eventVersion?: number;
  occurredAt?: string;
}

export interface OutboxValidationResult {
  valid: boolean;
  errors: string[];
}

export function mapInventoryOperationToOutboxType(op: InventoryOperationType): OutboxEventType {
  switch (op) {
    case 'RECEIVE': return 'StockReceived';
    case 'ISSUE': return 'StockIssued';
    case 'TRANSFER': return 'StockTransferred';
    case 'RESERVE': return 'StockReserved';
    case 'RELEASE_RESERVE': return 'StockReleased';
    case 'ADJUST':
    case 'RECONCILE':
    default: return 'StockAdjusted';
  }
}

export function sanitizeOutboxId(raw: string, maxLen: number = OUTBOX_FIELD_LIMITS.idMaxLen): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_\-.]/g, '_');
  const sliced = cleaned.slice(0, maxLen);
  return sliced.length > 0 ? sliced : `evt_${Date.now()}`;
}

export function truncateText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

export function buildOutboxEvent(input: BuildOutboxEventInput): IntegrationOutboxEvent {
  const occurredAt = truncateText(input.occurredAt || new Date().toISOString(), OUTBOX_FIELD_LIMITS.timestampMaxLen);
  const safeAggId = sanitizeOutboxId(input.aggregateId, OUTBOX_FIELD_LIMITS.aggregateIdMaxLen);
  const suffix = input.idempotencyKey
    ? sanitizeOutboxId(input.idempotencyKey, 80)
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const eventId = sanitizeOutboxId(`outbox_${input.eventType}_${suffix}`, OUTBOX_FIELD_LIMITS.idMaxLen);
  const idempotencyKey = sanitizeOutboxId(
    input.idempotencyKey || `${input.eventType}:${safeAggId}:${occurredAt}`,
    OUTBOX_FIELD_LIMITS.idempotencyKeyMaxLen
  );
  const correlationId = sanitizeOutboxId(
    input.correlationId || `corr_${suffix}`,
    OUTBOX_FIELD_LIMITS.correlationIdMaxLen
  );
  const actor = truncateText(input.actor || 'Sistem', OUTBOX_FIELD_LIMITS.actorMaxLen) || 'Sistem';
  const sourceVersion = Number.isInteger(input.sourceVersion) && (input.sourceVersion ?? 0) >= 1
    ? (input.sourceVersion as number)
    : 1;
  const eventVersion = Number.isInteger(input.eventVersion) && (input.eventVersion ?? 0) >= 1
    ? (input.eventVersion as number)
    : OUTBOX_ENVELOPE_VERSION;

  return {
    id: eventId,
    eventVersion,
    eventId,
    eventType: input.eventType,
    aggregateType: input.aggregateType,
    aggregateId: safeAggId,
    sourceSystem: 'CORE_FIRESTORE',
    sourceVersion,
    idempotencyKey,
    correlationId,
    actor,
    payload: { ...input.payload },
    occurredAt,
    publishedAt: null,
    attemptCount: 0,
    processingStatus: 'PENDING',
    lastError: null
  };
}

export function validateOutboxEvent(ev: IntegrationOutboxEvent): OutboxValidationResult {
  const errors: string[] = [];
  if (!ev.id || ev.id.length > OUTBOX_FIELD_LIMITS.idMaxLen || !VALID_ID_REGEX.test(ev.id)) {
    errors.push('Invalid outbox id');
  }
  if (ev.eventId !== ev.id) errors.push('eventId must match id');
  if (ev.eventVersion !== undefined && (!Number.isInteger(ev.eventVersion) || ev.eventVersion < 1 || ev.eventVersion > OUTBOX_ENVELOPE_VERSION)) {
    errors.push('Unsupported eventVersion');
  }
  if (!Number.isInteger(ev.sourceVersion) || ev.sourceVersion < 1) {
    errors.push('Invalid sourceVersion');
  }
  if (!OUTBOX_EVENT_TYPES.includes(ev.eventType)) errors.push('Unsupported eventType');
  if (!OUTBOX_AGGREGATE_TYPES.includes(ev.aggregateType)) errors.push('Unsupported aggregateType');
  if (!ev.aggregateId || ev.aggregateId.length > OUTBOX_FIELD_LIMITS.aggregateIdMaxLen) {
    errors.push('Invalid aggregateId');
  }
  if (!ev.idempotencyKey || ev.idempotencyKey.length > OUTBOX_FIELD_LIMITS.idempotencyKeyMaxLen) {
    errors.push('Invalid idempotencyKey');
  }
  if (!ev.correlationId || ev.correlationId.length > OUTBOX_FIELD_LIMITS.correlationIdMaxLen) {
    errors.push('Invalid correlationId');
  }
  if (!ev.actor || ev.actor.length > OUTBOX_FIELD_LIMITS.actorMaxLen) errors.push('Invalid actor');
  if (!ev.occurredAt || ev.occurredAt.length > OUTBOX_FIELD_LIMITS.timestampMaxLen) errors.push('Invalid occurredAt');
  if (!ev.payload || typeof ev.payload !== 'object' || Array.isArray(ev.payload)) {
    errors.push('Invalid payload');
  }
  if (!OUTBOX_STATUSES.includes(ev.processingStatus)) errors.push('Invalid processingStatus');
  if (!Number.isInteger(ev.attemptCount) || ev.attemptCount < 0 || ev.attemptCount > OUTBOX_FIELD_LIMITS.maxAttempts) {
    errors.push('Invalid attemptCount');
  }
  if (ev.lastError !== null && ev.lastError.length > OUTBOX_FIELD_LIMITS.errorMaxLen) {
    errors.push('lastError exceeds max length');
  }
  return { valid: errors.length === 0, errors };
}

export function createOutboxWriteOp(input: BuildOutboxEventInput): AtomicWriteOperation {
  const event = buildOutboxEvent(input);
  const check = validateOutboxEvent(event);
  if (!check.valid) {
    throw new Error(`Outbox event validation failed: ${check.errors.join(', ')}`);
  }
  return {
    colName: 'integrationOutbox',
    id: event.id,
    data: event as unknown as Record<string, unknown>
  };
}
