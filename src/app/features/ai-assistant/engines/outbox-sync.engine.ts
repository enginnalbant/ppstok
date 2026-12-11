import {
  type GraphEdge,
  type GraphNode,
  type IntegrationOutboxEvent,
  OUTBOX_FIELD_LIMITS,
  type OutboxQueueStats
} from '../../../models';

export interface OutboxTransitionDecision {
  shouldUpdate: boolean;
  nextStatus: IntegrationOutboxEvent['processingStatus'];
  nextAttemptCount: number;
  publishedAt: string | null;
  lastError: string | null;
  outcome: 'PUBLISHED' | 'DUPLICATE_SKIPPED' | 'FAILED' | 'DEAD_LETTER';
}

export function summarizeOutboxQueue(events: readonly IntegrationOutboxEvent[]): OutboxQueueStats {
  const stats: OutboxQueueStats = {
    total: events.length,
    pending: 0,
    processing: 0,
    published: 0,
    failed: 0,
    deadLetter: 0
  };
  for (const ev of events) {
    if (ev.processingStatus === 'PENDING') stats.pending++;
    else if (ev.processingStatus === 'PROCESSING') stats.processing++;
    else if (ev.processingStatus === 'PUBLISHED') stats.published++;
    else if (ev.processingStatus === 'FAILED') stats.failed++;
    else if (ev.processingStatus === 'DEAD_LETTER') stats.deadLetter++;
  }
  return stats;
}

export function computeEventTransition(
  event: IntegrationOutboxEvent,
  seenEventIds: ReadonlySet<string>,
  errorMessage?: string | null,
  maxAttempts: number = OUTBOX_FIELD_LIMITS.maxAttempts
): OutboxTransitionDecision {
  if (event.processingStatus === 'PUBLISHED' || seenEventIds.has(event.eventId)) {
    return {
      shouldUpdate: false,
      nextStatus: event.processingStatus,
      nextAttemptCount: event.attemptCount,
      publishedAt: event.publishedAt,
      lastError: event.lastError,
      outcome: 'DUPLICATE_SKIPPED'
    };
  }

  const nextAttemptCount = Math.min(maxAttempts, Number(event.attemptCount || 0) + 1);
  if (errorMessage) {
    const dead = nextAttemptCount >= maxAttempts;
    return {
      shouldUpdate: true,
      nextStatus: dead ? 'DEAD_LETTER' : 'FAILED',
      nextAttemptCount,
      publishedAt: null,
      lastError: errorMessage.slice(0, OUTBOX_FIELD_LIMITS.errorMaxLen),
      outcome: dead ? 'DEAD_LETTER' : 'FAILED'
    };
  }

  return {
    shouldUpdate: true,
    nextStatus: 'PUBLISHED',
    nextAttemptCount,
    publishedAt: new Date().toISOString(),
    lastError: null,
    outcome: 'PUBLISHED'
  };
}

export function projectOutboxEventToGraphDelta(
  event: IntegrationOutboxEvent
): { event_id: string; nodes: GraphNode[]; edges: GraphEdge[] } {
  const now = new Date().toISOString();
  const payload = event.payload || {};
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const code = String(payload['productCode'] || payload['partId'] || event.aggregateId);
  const name = String(payload['productName'] || payload['orderNo'] || code);

  if (event.eventType.startsWith('Stock')) {
    const pid = `PRODUCT-${code}`;
    const mid = `STOCKMOVEMENT-${event.aggregateId}`;
    nodes.push({
      id: pid, label: 'Product', sourceId: code, sourceSystem: event.sourceSystem,
      name, sourceVersion: event.sourceVersion, lastSyncedAt: now, metadata: { code }
    });
    nodes.push({
      id: mid, label: 'StockMovement', sourceId: event.aggregateId, sourceSystem: event.sourceSystem,
      name: `${event.eventType}: ${code}`, sourceVersion: event.sourceVersion, lastSyncedAt: now,
      metadata: { qty: Number(payload['quantity'] || 0) }
    });
    edges.push({ id: `${pid}|DELIVERED_AS|${mid}`, source: pid, target: mid, type: 'DELIVERED_AS', eventId: event.eventId });
  } else if (event.eventType === 'PurchaseRequestCreated') {
    const pid = `PRODUCT-${code}`;
    const rid = `PURCHASEREQUEST-${event.aggregateId}`;
    nodes.push({
      id: pid, label: 'Product', sourceId: code, sourceSystem: event.sourceSystem,
      name, sourceVersion: event.sourceVersion, lastSyncedAt: now, metadata: { code }
    });
    nodes.push({
      id: rid, label: 'PurchaseRequest', sourceId: event.aggregateId, sourceSystem: event.sourceSystem,
      name: `Talep: ${code}`, sourceVersion: event.sourceVersion, lastSyncedAt: now,
      metadata: { qty: Number(payload['quantity'] || 0) }
    });
    edges.push({ id: `${pid}|REQUESTED_AS|${rid}`, source: pid, target: rid, type: 'REQUESTED_AS', eventId: event.eventId });
  } else {
    const aid = `CURRENTACCOUNT-${String(payload['cariId'] || event.aggregateId)}`;
    nodes.push({
      id: aid, label: 'CurrentAccount', sourceId: String(payload['cariId'] || event.aggregateId),
      sourceSystem: event.sourceSystem, name, sourceVersion: event.sourceVersion, lastSyncedAt: now, metadata: {}
    });
  }
  return { event_id: event.eventId, nodes, edges };
}
