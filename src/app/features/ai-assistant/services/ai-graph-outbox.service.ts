import { Injectable, computed, inject, signal } from '@angular/core';
import { OutboxDbService, type OutboxTransitionPatch } from '../../../core/outbox/outbox-db.service';
import { AppStoreService } from '../../../core/state/app-store.service';
import type { GraphNodeLabel, IntegrationOutboxEvent, OutboxProcessorLogEntry } from '../../../models';
import { buildBusinessKnowledgeGraph, computeGraphLayout, findNodeNeighborhood } from '../engines/knowledge-graph.engine';
import { computeEventTransition, projectOutboxEventToGraphDelta, summarizeOutboxQueue } from '../engines/outbox-sync.engine';

@Injectable({ providedIn: 'root' })
export class AiGraphOutboxService {
  private readonly store = inject(AppStoreService);
  private readonly outboxDb = inject(OutboxDbService);
  private readonly seenEventIds = new Set<string>();

  readonly graphApiUrl = signal<string>('http://localhost:8020');
  /** Production delivery is owned by server `event-worker` (ADR-001). Browser delivery is opt-in local preview only. */
  readonly browserDeliveryEnabled = signal<boolean>(false);
  readonly selectedLabel = signal<GraphNodeLabel | 'ALL'>('ALL');
  readonly selectedNodeId = signal<string | null>(null);
  readonly outboxEvents = signal<IntegrationOutboxEvent[]>([]);
  readonly syncLogs = signal<OutboxProcessorLogEntry[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isProcessing = signal<boolean>(false);
  readonly statusBanner = signal<string | null>(null);
  readonly graphRebuildTick = signal<number>(0);

  readonly knowledgeGraph = computed(() => {
    this.graphRebuildTick();
    return buildBusinessKnowledgeGraph(
      {
        stocks: this.store.stokKartlari(),
        orders: this.store.siparisler(),
        cariler: this.store.cariler(),
        cariMovements: this.store.cariMovements(),
        fasonIsler: this.store.subcontractingWorks(),
        quotations: this.store.invDb.purchaseQuotations(),
        requisitions: this.store.requisitions()
      },
      this.store.invDb.warehouses(),
      8
    );
  });

  readonly filteredNodes = computed(() => {
    const filter = this.selectedLabel();
    const all = this.knowledgeGraph().nodes;
    return filter === 'ALL' ? all : all.filter(n => n.label === filter);
  });

  readonly positionedNodes = computed(() => computeGraphLayout(this.filteredNodes(), 860, 420));

  readonly visibleEdges = computed(() => {
    const visibleIds = new Set(this.filteredNodes().map(n => n.id));
    return this.knowledgeGraph().edges.filter(e => visibleIds.has(e.source) && visibleIds.has(e.target));
  });

  readonly activeNodeId = computed(() => {
    const picked = this.selectedNodeId();
    const nodes = this.filteredNodes();
    if (picked && nodes.some(n => n.id === picked)) return picked;
    return nodes.find(n => n.label === 'Product')?.id || nodes[0]?.id || null;
  });

  readonly selectedNeighborhood = computed(() => {
    const id = this.activeNodeId();
    return id ? findNodeNeighborhood(this.knowledgeGraph(), id) : null;
  });

  readonly queueStats = computed(() => summarizeOutboxQueue(this.outboxEvents()));

  readonly riskNodeCount = computed(() =>
    this.knowledgeGraph().nodes.filter(n => n.riskTone === 'danger' || n.riskTone === 'warning').length
  );

  readonly coveredLabelCount = computed(() => Object.keys(this.knowledgeGraph().countsByLabel).length);

  readonly hasMoreOutbox = this.outboxDb.hasMoreEvents;

  async refreshOutbox(): Promise<void> {
    this.isLoading.set(true);
    try {
      const list = await this.outboxDb.fetchRecentEvents(50, false);
      this.outboxEvents.set(list);
    } finally {
      this.isLoading.set(false);
    }
  }

  async loadMoreOutbox(): Promise<void> {
    if (this.isLoading() || !this.hasMoreOutbox()) return;
    this.isLoading.set(true);
    try {
      const more = await this.outboxDb.fetchRecentEvents(50, true);
      if (more.length > 0) {
        const seen = new Set(this.outboxEvents().map(e => e.id));
        this.outboxEvents.update(curr => [...curr, ...more.filter(e => !seen.has(e.id))]);
      }
    } finally {
      this.isLoading.set(false);
    }
  }

  async emitSampleOutboxEvent(): Promise<void> {
    const topStock = this.store.stokKartlari()[0];
    const code = topStock?.productCode || 'PP001298';
    const name = topStock?.productName || '5MM SAC';
    const created = await this.outboxDb.emitStandalone({
      eventType: 'StockAdjusted',
      aggregateType: 'StockMovement',
      aggregateId: `sync_probe_${Date.now().toString(36)}`,
      actor: 'Outbox Worker Testi',
      payload: { productCode: code, productName: name, quantity: topStock?.initialQty ?? 0, unit: topStock?.unit || 'Ad' }
    });
    if (created) {
      this.statusBanner.set(`Yeni PENDING event kuyruğa eklendi: ${created.eventType} (${created.id})`);
      await this.refreshOutbox();
    }
  }

  async processPendingEvents(): Promise<void> {
    if (this.isProcessing()) return;
    if (!this.browserDeliveryEnabled()) {
      this.statusBanner.set('Salt-okunur mod: Üretim outbox teslimatı sunucu event-worker tarafından yönetilir (ADR-001).');
      await this.refreshOutbox();
      return;
    }
    this.isProcessing.set(true);
    const newLogs: OutboxProcessorLogEntry[] = [];
    const batchUpdates: { event: IntegrationOutboxEvent; patch: OutboxTransitionPatch }[] = [];
    try {
      const pending = this.outboxEvents().filter(e => e.processingStatus === 'PENDING' || e.processingStatus === 'FAILED');
      if (pending.length === 0) {
        this.statusBanner.set('İşlenecek bekleyen (PENDING/FAILED) outbox kaydı bulunmuyor.');
        return;
      }
      for (const ev of pending) {
        const delta = projectOutboxEventToGraphDelta(ev);
        const remoteOk = await this.tryPostGraph('/api/graph/upsert', delta);
        const decision = computeEventTransition(ev, this.seenEventIds, remoteOk ? null : 'Graph API request failed');
        if (decision.shouldUpdate) {
          batchUpdates.push({
            event: ev,
            patch: {
              processingStatus: decision.nextStatus, attemptCount: decision.nextAttemptCount,
              publishedAt: decision.publishedAt ?? null, lastError: decision.lastError ?? null
            }
          });
          if (decision.outcome === 'PUBLISHED') this.seenEventIds.add(ev.eventId);
        }
        newLogs.push({
          id: `log_${ev.id}_${Date.now().toString(36)}`, eventId: ev.eventId, eventType: ev.eventType,
          outcome: decision.outcome, target: remoteOk ? 'LADYBUG_API' : 'LOCAL_GRAPH',
          detail: remoteOk
            ? `${delta.nodes.length} düğüm, ${delta.edges.length} ilişki uzak Graph API'ye iletildi`
            : `Uzak Graph API teslimatı başarısız (${decision.nextStatus})`,
          timestamp: new Date().toISOString()
        });
      }
      await this.outboxDb.batchUpdateEventTransitions(batchUpdates);
      this.syncLogs.update(curr => [...newLogs, ...curr].slice(0, 40));
      this.graphRebuildTick.update(v => v + 1);
      await this.refreshOutbox();
      const publishedCount = batchUpdates.filter(u => u.patch.processingStatus === 'PUBLISHED').length;
      const failedCount = batchUpdates.length - publishedCount;
      this.statusBanner.set(
        failedCount > 0
          ? `${publishedCount} kayıt PUBLISHED, ${failedCount} kayıt FAILED/DEAD_LETTER olarak güncellendi.`
          : `${publishedCount} outbox kaydı uzak Graph API onayıyla PUBLISHED durumuna alındı.`
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  async rebuildGraphFromCore(): Promise<void> {
    this.graphRebuildTick.update(v => v + 1);
    const graph = this.knowledgeGraph();
    const remoteOk = await this.tryPostGraph('/api/graph/rebuild', {
      nodes: graph.nodes.map(n => ({ id: n.id, label: n.label, source_id: n.sourceId, source_system: n.sourceSystem, name: n.name, metadata: n.metadata, last_synced_at: n.lastSyncedAt, source_version: n.sourceVersion })),
      edges: graph.edges
    });
    const entry: OutboxProcessorLogEntry = {
      id: `rebuild_${Date.now().toString(36)}`, eventId: 'CORE_REBUILD', eventType: 'GraphRebuild', outcome: 'REBUILT',
      target: remoteOk ? 'LADYBUG_API' : 'LOCAL_GRAPH', detail: `${graph.nodes.length} düğüm ve ${graph.edges.length} ilişki Core DB’den yeniden oluşturuldu`, timestamp: new Date().toISOString()
    };
    this.syncLogs.update(curr => [entry, ...curr].slice(0, 40));
    this.statusBanner.set(remoteOk
      ? `Graph API ile ${graph.nodes.length} düğüm ve ${graph.edges.length} ilişki senkronize edildi.`
      : `Yerel Bilgi Grafı Core DB’den yeniden kuruldu (${graph.nodes.length} düğüm, ${graph.edges.length} ilişki).`);
  }

  private async tryPostGraph(path: string, body: unknown): Promise<boolean> {
    const base = this.graphApiUrl().trim().replace(/\/+$/, '');
    if (!base) return false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1800);
    try {
      const res = await fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
      return res.ok;
    } catch { return false; } finally { clearTimeout(timer); }
  }
}
