import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  GRAPH_NODE_LABELS,
  GRAPH_RELATIONSHIP_TYPES,
  type IntegrationOutboxEvent,
  OUTBOX_EVENT_TYPES
} from '../../../models';
import {
  buildBusinessKnowledgeGraph,
  computeGraphLayout,
  findNodeNeighborhood
} from './knowledge-graph.engine';
import {
  computeEventTransition,
  projectOutboxEventToGraphDelta,
  summarizeOutboxQueue
} from './outbox-sync.engine';

describe('Phase 6 & 7 — LadybugDB Knowledge Graph & Outbox Event Worker', () => {
  it('defines all 15 canonical Node labels and 15 Relationship types matching Python LadybugDB schema', () => {
    assert.equal(GRAPH_NODE_LABELS.length, 15);
    assert.equal(GRAPH_RELATIONSHIP_TYPES.length, 15);
    const pySchema = readFileSync('services/graph-service/schema/cypher_schema.py', 'utf8');
    for (const label of GRAPH_NODE_LABELS) assert.ok(pySchema.includes(`"${label}"`), `Missing label ${label}`);
    for (const rel of GRAPH_RELATIONSHIP_TYPES) assert.ok(pySchema.includes(`"${rel}"`), `Missing rel ${rel}`);
  });

  it('projects Core DB records into Knowledge Graph with strict sourceId provenance & neighborhood traversal', () => {
    const graph = buildBusinessKnowledgeGraph(
      {
        stocks: [{ id: 'st1', productCode: 'SAC-5MM', productName: '5mm Sac', unit: 'Ad', initialQty: 4, safetyStock: 20 }],
        orders: [{
          id: 'po1', orderNo: 'SIP-2026-01', cariId: 'c1', date: '2026-12-09', siparisDurumu: 'Yolda',
          items: [{ id: 'i1', productCode: 'SAC-5MM', productName: '5mm Sac', quantity: 50, unit: 'Ad', unitPrice: 100, currency: 'TRY', deliveries: [] }]
        }],
        cariler: [{ id: 'c1', name: 'Özen Civata', authorizedPerson: 'Ahmet Bey' }],
        cariMovements: [],
        fasonIsler: [{
          id: 'f1', fasonNo: 'FSN-01', productCode: 'SAC-5MM', productName: '5mm Sac',
          quantity: 30, receivedQty: 10, status: 'İŞLEMEDE', subcontractorId: 'sub1', subcontractorName: 'Yıldız Lazer',
          date: '2026-12-01'
        } as any],
        quotations: [],
        requisitions: [{
          id: 'r1', productCode: 'SAC-5MM', productName: '5mm Sac', quantity: 16,
          urgency: 'Kritik', requestor: 'AI', date: '2026-12-09', status: 'Beklemede'
        }]
      },
      [{ id: 'w1', code: 'ANA', name: 'Ana Depo', active: true, createdAt: '2026-01-01', updatedAt: '2026-01-01' }]
    );

    assert.ok(graph.nodes.every(n => n.sourceId.length > 0 && n.sourceSystem === 'CORE_FIRESTORE'));
    const hood = findNodeNeighborhood(graph, 'PRODUCT-SAC-5MM');
    assert.ok(hood);
    assert.ok(hood.neighbors.some(n => n.label === 'Supplier' && n.name === 'Özen Civata'));
    assert.ok(hood.neighbors.some(n => n.label === 'PurchaseOrder' && n.name === 'SIP-2026-01'));
    assert.ok(hood.neighbors.some(n => n.label === 'Subcontractor' && n.name === 'Yıldız Lazer'));
    assert.ok(hood.neighbors.some(n => n.label === 'Warehouse' && n.name === 'Ana Depo'));
    assert.ok(hood.cypherPreview.includes('MATCH (n:Product'));

    const layout = computeGraphLayout(graph.nodes, 860, 420);
    assert.equal(layout.length, graph.nodes.length);
    assert.ok(layout.every(n => n.x > 0 && n.y > 0));
  });

  it('enforces Outbox idempotency, retry backoff, DEAD_LETTER transition, and Graph delta projection', () => {
    const baseEvent: IntegrationOutboxEvent = {
      id: 'evt_1', eventId: 'evt_1', eventType: 'PurchaseRequestCreated',
      aggregateType: 'PurchaseRequest', aggregateId: 'req_1', sourceSystem: 'CORE_FIRESTORE',
      sourceVersion: 1, idempotencyKey: 'k1', correlationId: 'c1', actor: 'AI',
      payload: { productCode: 'SAC-5MM', productName: '5mm Sac', quantity: 20 },
      occurredAt: '2026-12-09T10:00:00Z', publishedAt: null, attemptCount: 0,
      processingStatus: 'PENDING', lastError: null
    };

    const okRes = computeEventTransition(baseEvent, new Set());
    assert.equal(okRes.outcome, 'PUBLISHED');
    assert.equal(okRes.nextStatus, 'PUBLISHED');
    assert.equal(okRes.nextAttemptCount, 1);

    const dupRes = computeEventTransition(baseEvent, new Set(['evt_1']));
    assert.equal(dupRes.outcome, 'DUPLICATE_SKIPPED');
    assert.equal(dupRes.shouldUpdate, false);

    const deadRes = computeEventTransition({ ...baseEvent, attemptCount: 9 }, new Set(), 'Graph API timeout', 10);
    assert.equal(deadRes.outcome, 'DEAD_LETTER');
    assert.equal(deadRes.nextStatus, 'DEAD_LETTER');

    const delta = projectOutboxEventToGraphDelta(baseEvent);
    assert.equal(delta.nodes.length, 2);
    assert.equal(delta.edges[0].type, 'REQUESTED_AS');

    const stats = summarizeOutboxQueue([baseEvent, { ...baseEvent, id: 'evt_2', processingStatus: 'PUBLISHED' }]);
    assert.equal(stats.pending, 1);
    assert.equal(stats.published, 1);
  });

  it('verifies Python event-worker covers all 21 canonical outbox event types & SKIP LOCKED polling', () => {
    const routerPy = readFileSync('services/event-worker/handlers/event_router.py', 'utf8');
    const workerPy = readFileSync('services/event-worker/worker.py', 'utf8');
    for (const evType of OUTBOX_EVENT_TYPES) {
      assert.ok(routerPy.includes(`"${evType}"`), `Missing Python router support for ${evType}`);
    }
    assert.ok(workerPy.includes('FOR UPDATE SKIP LOCKED'));
    assert.ok(workerPy.includes('DEAD_LETTER'));
  });
});
