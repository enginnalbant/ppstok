import {
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar
} from 'drizzle-orm/pg-core';

export { aiAuditLogs, aiDocuments, aiGatewayApprovals } from './ai-schema';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

export const integrationOutbox = pgTable(
  'integration_outbox',
  {
    eventId: varchar('event_id', { length: 128 }).primaryKey(),
    eventVersion: integer('event_version').notNull().default(1),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    aggregateType: varchar('aggregate_type', { length: 64 }).notNull(),
    aggregateId: varchar('aggregate_id', { length: 128 }).notNull(),
    sourceSystem: varchar('source_system', { length: 32 }).notNull().default('CORE_FIRESTORE'),
    sourceVersion: integer('source_version').notNull().default(1),
    idempotencyKey: varchar('idempotency_key', { length: 160 }).notNull().unique(),
    correlationId: varchar('correlation_id', { length: 128 }).notNull(),
    actor: varchar('actor', { length: 120 }).notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    attemptCount: integer('attempt_count').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).defaultNow().notNull(),
    processingStatus: varchar('processing_status', { length: 24 }).notNull().default('PENDING'),
    lastError: varchar('last_error', { length: 500 })
  },
  (t) => [index('idx_outbox_retry_due').on(t.processingStatus, t.nextAttemptAt, t.occurredAt)]
);

export const outboxConsumerReceipts = pgTable(
  'outbox_consumer_receipts',
  {
    consumerName: varchar('consumer_name', { length: 80 }).notNull(),
    eventId: varchar('event_id', { length: 128 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 160 }).notNull(),
    eventVersion: integer('event_version').notNull().default(1),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    aggregateType: varchar('aggregate_type', { length: 64 }).notNull(),
    aggregateId: varchar('aggregate_id', { length: 128 }).notNull(),
    sourceVersion: integer('source_version').notNull(),
    outcome: varchar('outcome', { length: 32 }).notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [
    primaryKey({ columns: [t.consumerName, t.eventId] }),
    uniqueIndex('uq_consumer_receipts_idem').on(t.consumerName, t.idempotencyKey),
    index('idx_consumer_receipts_agg').on(t.consumerName, t.aggregateType, t.aggregateId, t.sourceVersion)
  ]
);

export const stockProjectionState = pgTable(
  'stock_projection_state',
  {
    inventoryScopeId: varchar('inventory_scope_id', { length: 128 }).notNull(),
    partId: varchar('part_id', { length: 128 }).notNull(),
    productCode: varchar('product_code', { length: 128 }).notNull(),
    lastSourceVersion: integer('last_source_version').notNull(),
    lastEventId: varchar('last_event_id', { length: 128 }).notNull(),
    projectedQty: numeric('projected_qty', { precision: 18, scale: 4 }).notNull().default('0'),
    reservedQty: numeric('reserved_qty', { precision: 18, scale: 4 }).notNull().default('0'),
    lastWarehouseId: varchar('last_warehouse_id', { length: 128 }),
    lastLocationId: varchar('last_location_id', { length: 128 }),
    lastMovementType: varchar('last_movement_type', { length: 64 }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [primaryKey({ columns: [t.inventoryScopeId, t.partId] })]
);

export const integrationOutboxDlq = pgTable(
  'integration_outbox_dlq',
  {
    eventId: varchar('event_id', { length: 128 }).primaryKey(),
    eventVersion: integer('event_version').notNull().default(1),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    aggregateType: varchar('aggregate_type', { length: 64 }).notNull(),
    aggregateId: varchar('aggregate_id', { length: 128 }).notNull(),
    sourceVersion: integer('source_version').notNull().default(1),
    idempotencyKey: varchar('idempotency_key', { length: 160 }).notNull(),
    correlationId: varchar('correlation_id', { length: 128 }).notNull(),
    actor: varchar('actor', { length: 120 }).notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    attemptCount: integer('attempt_count').notNull(),
    failureCategory: varchar('failure_category', { length: 40 }).notNull(),
    lastError: varchar('last_error', { length: 500 }).notNull(),
    failedAt: timestamp('failed_at', { withTimezone: true }).defaultNow().notNull(),
    replayedAt: timestamp('replayed_at', { withTimezone: true })
  },
  (t) => [index('idx_outbox_dlq_category_time').on(t.failureCategory, t.failedAt)]
);
