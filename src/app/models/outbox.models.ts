export const OUTBOX_EVENT_TYPES = [
  'StockReceived', 'StockIssued', 'StockTransferred', 'StockAdjusted', 'StockReserved', 'StockReleased',
  'PurchaseRequestCreated', 'SupplierQuoteReceived', 'SupplierQuoteUpdated',
  'PurchaseOrderCreated', 'PurchaseOrderApproved', 'PurchaseOrderDelivered',
  'SubcontractOrderCreated', 'SubcontractMaterialSent', 'SubcontractMaterialReturned',
  'SubcontractOperationStarted', 'SubcontractOperationCompleted',
  'AccountTransactionCreated', 'InvoiceCreated', 'PaymentRecorded', 'PaymentReversed'
] as const;

export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

export const OUTBOX_AGGREGATE_TYPES = [
  'Product', 'StockItem', 'StockMovement', 'PurchaseRequest', 'SupplierQuote',
  'PurchaseOrder', 'SubcontractOrder', 'CurrentAccount', 'Invoice', 'Payment'
] as const;

export type OutboxAggregateType = (typeof OUTBOX_AGGREGATE_TYPES)[number];
export const OUTBOX_STATUSES = ['PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED', 'DEAD_LETTER'] as const;
export type OutboxProcessingStatus = (typeof OUTBOX_STATUSES)[number];

export const OUTBOX_ENVELOPE_VERSION = 1 as const;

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
  ownerId?: string;
  eventVersion?: number;
  eventId: string;
  eventType: OutboxEventType;
  aggregateType: OutboxAggregateType;
  aggregateId: string;
  sourceSystem: 'CORE_FIRESTORE' | 'CORE_POSTGRES';
  sourceVersion: number;
  idempotencyKey: string;
  correlationId: string;
  actor: string;
  payload: Record<string, any>;
  occurredAt: string;
  publishedAt: string | null;
  nextAttemptAt?: string | null;
  attemptCount: number;
  processingStatus: OutboxProcessingStatus;
  lastError: string | null;
}

export interface OutboxProcessorLogEntry {
  id: string;
  eventId: string;
  eventType?: OutboxEventType | string;
  outcome: string;
  timestamp: string;
  detail?: string;
  [key: string]: any;
}

export interface OutboxQueueStats {
  total: number;
  pending: number;
  processing: number;
  published: number;
  failed: number;
  deadLetter: number;
  [key: string]: any;
}

export interface DataOwnershipContract {
  collection: string;
  sourceOfTruth: 'core' | 'ai' | 'graph';
  appendOnly: boolean;
  domain: string;
}

const CORE_COLLECTIONS = [
  'cariler', 'siparisler', 'stoklar', 'plannedOrders', 'talepler', 'cariHareketleri',
  'fasonIsler', 'mutabakatlar', 'stokHareketleri', 'notebooks', 'notes', 'todos',
  'events', 'reminders', 'bookmarks', 'jobShipments', 'sablonlar', 'stokSayimRaporlar', 'cariFasonFiyatlar',
  'partCategories', 'warehouses', 'stockLocations', 'stockItems', 'supplierParts',
  'purchaseQuotations', 'inventoryLedger', 'inventoryEvents', 'inventorySettings',
  'stockReceipts', 'inventoryCounters', 'integrationOutbox'
] as const;

const APPEND_ONLY_SET = new Set(['inventoryLedger', 'integrationOutbox', 'cariHareketleri', 'inventoryEvents', 'stokHareketleri']);

export const DATA_OWNERSHIP_REGISTRY: readonly DataOwnershipContract[] = CORE_COLLECTIONS.map(collection => ({
  collection,
  sourceOfTruth: 'core',
  appendOnly: APPEND_ONLY_SET.has(collection),
  domain: collection === 'integrationOutbox' ? 'outbox' : 'core-erp'
}));

export function getOwnershipContract(collection: string): DataOwnershipContract | undefined {
  return DATA_OWNERSHIP_REGISTRY.find(c => c.collection === collection);
}
