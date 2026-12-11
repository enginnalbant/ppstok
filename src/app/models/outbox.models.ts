export const OUTBOX_EVENT_TYPES = [
  'StockReceived',
  'StockIssued',
  'StockTransferred',
  'StockAdjusted',
  'StockReserved',
  'StockReleased',
  'PurchaseRequestCreated',
  'SupplierQuoteReceived',
  'SupplierQuoteUpdated',
  'PurchaseOrderCreated',
  'PurchaseOrderApproved',
  'PurchaseOrderDelivered',
  'SubcontractOrderCreated',
  'SubcontractMaterialSent',
  'SubcontractMaterialReturned',
  'SubcontractOperationStarted',
  'SubcontractOperationCompleted',
  'AccountTransactionCreated',
  'InvoiceCreated',
  'PaymentRecorded',
  'PaymentReversed'
] as const;

export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

export const OUTBOX_AGGREGATE_TYPES = [
  'Product',
  'StockItem',
  'StockMovement',
  'PurchaseRequest',
  'SupplierQuote',
  'PurchaseOrder',
  'SubcontractOrder',
  'CurrentAccount',
  'Invoice',
  'Payment'
] as const;

export type OutboxAggregateType = (typeof OUTBOX_AGGREGATE_TYPES)[number];

export const OUTBOX_STATUSES = [
  'PENDING',
  'PROCESSING',
  'PUBLISHED',
  'FAILED',
  'DEAD_LETTER'
] as const;

export type OutboxProcessingStatus = (typeof OUTBOX_STATUSES)[number];

export const OUTBOX_FIELD_LIMITS = {
  idMaxLen: 128,
  aggregateIdMaxLen: 128,
  idempotencyKeyMaxLen: 160,
  correlationIdMaxLen: 128,
  actorMaxLen: 120,
  timestampMaxLen: 64,
  errorMaxLen: 500,
  maxAttempts: 10
} as const;

export interface IntegrationOutboxEvent {
  id: string;
  eventId: string;
  eventType: OutboxEventType;
  aggregateType: OutboxAggregateType;
  aggregateId: string;
  sourceSystem: 'CORE_FIRESTORE' | 'CORE_POSTGRES';
  sourceVersion: number;
  idempotencyKey: string;
  correlationId: string;
  actor: string;
  payload: Record<string, unknown>;
  occurredAt: string;
  publishedAt: string | null;
  attemptCount: number;
  processingStatus: OutboxProcessingStatus;
  lastError: string | null;
}
