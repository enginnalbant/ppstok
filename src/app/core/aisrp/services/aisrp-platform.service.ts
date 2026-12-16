import { Injectable, computed, inject, signal } from '@angular/core';
import type {
  AisrpFeedbackRecord, AisrpInputChannel, AisrpModelRegistryEntry, AisrpTelemetrySnapshot, BarcodeSymbology,
  DuplicatePolicy, LabelUnderstandingResult, ProductIdentifierRecord, ProductResolutionResult,
  RecognitionEvent, ResolutionCandidate, ScanSessionItem, ScanSessionMode, ScanSessionRecord
} from '../../../models';
import { AppStoreService } from '../../state/app-store.service';
import { AisrpCameraService } from './aisrp-camera.service';
import { AisrpReferenceCatalogService } from './aisrp-reference-catalog.service';
import { validateBarcode } from '../recognition/barcode-validator.utils';
import { parseGs1Payload } from '../recognition/gs1-parser.utils';
import { classifyQrPayload } from '../recognition/qr-intelligence.utils';
import { understandProductLabel } from '../recognition/label-understanding.utils';
import { buildIdentifierRegistry, type IdentifierSeedEntry } from '../identity/identifier-registry.utils';
import { resolveStockIdentity } from '../identity/stock-resolver.utils';
import { buildAisrpIndexFabric } from '../indexing/multi-layer-index.utils';
import { AisrpLocalIndexStore, toLocalCatalogEntry } from '../indexing/local-indexeddb.utils';
import { buildProductKnowledgeGraph, getRelatedProductContext, makeGraphNodeId, traverseProductRelations, type GraphTraversalResult } from '../graph/knowledge-graph.utils';
import { universalSemanticStockSearch } from '../intelligence/ai-gateway.utils';
import { approveFeedbackRecord, DEFAULT_AISRP_MODELS, type FeedbackInput, promoteApprovedFeedbackToAlias, recordRecognitionFeedback, rollbackModelVersion } from '../intelligence/learning-engine.utils';
import { applyRecognitionResult, createScanSession, exportSessionAsJson, removeSessionItem, resolveUnresolvedItem, restoreSessionFromJson, transitionSessionState, undoLastScan, updateSessionItemQuantity } from '../sessions/session-engine.utils';
import { createTelemetrySnapshot, recordDuplicateSuppressed, recordFeedbackMetric, recordResolutionMetric, recordStaleRejected, setOfflinePendingOps } from '../sessions/telemetry.utils';

export type AisrpOperationType = 'RECEIVE' | 'ISSUE' | 'ADJUST' | 'TRANSFER';
export interface AisrpProcessInputExtra { format?: BarcodeSymbology; label?: LabelUnderstandingResult; decodeDurationMs?: number; }
export interface AisrpOperationDraft { sessionId: string; opType: AisrpOperationType; createdAt: string; items: ScanSessionItem[]; unresolvedCount: number; totalQuantity: number; }
export interface AisrpProductGraphContext { relatedProductIds: string[]; relations: string[]; hasVerifiedSubstitute: boolean; traversal: GraphTraversalResult; }

const LAST_SESSION_STORAGE_KEY = 'aisrp_last_session_v1';

@Injectable({ providedIn: 'root' })
export class AisrpPlatformService {
  private readonly store = inject(AppStoreService); private readonly refCatalog = inject(AisrpReferenceCatalogService);
  readonly camera = inject(AisrpCameraService); private readonly localStore = new AisrpLocalIndexStore();
  private seqCounter = 0; private eventCounter = 0;

  readonly session = signal<ScanSessionRecord>(createScanSession({ mode: 'single' })); readonly activeChannel = signal<AisrpInputChannel>('camera');
  readonly lastEvent = signal<RecognitionEvent | null>(null); readonly lastResolution = signal<ProductResolutionResult | null>(null);
  readonly searchQuery = signal(''); readonly searchResults = signal<ResolutionCandidate[]>([]);
  readonly telemetry = signal<AisrpTelemetrySnapshot>(createTelemetrySnapshot()); readonly feedbackList = signal<AisrpFeedbackRecord[]>([]);
  readonly models = signal<AisrpModelRegistryEntry[]>([...DEFAULT_AISRP_MODELS]); readonly customIdentifiers = signal<ProductIdentifierRecord[]>([]);
  readonly localIndexSyncedAt = signal<string | null>(null); readonly offlineQueueCount = signal(0);

  readonly identifierRegistry = computed(() => {
    const approvedAliases: IdentifierSeedEntry[] = this.feedbackList()
      .filter(f => f.verificationStatus === 'verified' && f.selectedProductId && (f.addedAlias || f.originalInput))
      .map(f => ({ productId: f.selectedProductId!, value: (f.addedAlias ?? f.originalInput).trim(), scheme: 'ALIAS', source: 'manual', verificationStatus: 'verified' }));
    const customSeeds: IdentifierSeedEntry[] = this.customIdentifiers().map(c => ({
      productId: c.productId, value: c.rawValue, scheme: c.scheme, source: c.source, verificationStatus: c.verificationStatus, isPrimary: c.isPrimary
    }));
    return buildIdentifierRegistry(this.refCatalog.recognitionCatalog(), { tenantId: this.session().tenantId, aliases: [...approvedAliases, ...customSeeds] });
  });

  readonly indexFabric = computed(() => buildAisrpIndexFabric(this.refCatalog.recognitionCatalog(), this.identifierRegistry().records, this.session().tenantId));

  readonly knowledgeGraph = computed(() => {
    const products = this.refCatalog.recognitionCatalog();
    const locMap = new Map(this.store.invDb.stockLocations().map(l => [l.id, l]));
    const activeWh = new Set(this.store.invDb.warehouses().map(w => w.id));
    const warehouses: Array<{ productId: string; warehouseId: string; locationId?: string }> = this.store.invDb.stockItems()
      .map(si => ({ productId: si.partId, warehouseId: si.warehouseId, locationId: si.locationId }));
    for (const p of products) {
      const loc = p.defaultLocationId ? locMap.get(p.defaultLocationId) : undefined;
      if (loc && (activeWh.size === 0 || activeWh.has(loc.warehouseId))) warehouses.push({ productId: p.id, warehouseId: loc.warehouseId, locationId: loc.id });
    }
    return buildProductKnowledgeGraph({ tenantId: this.session().tenantId, products, identifiers: this.identifierRegistry().records, warehouses });
  });

  startSession(mode: ScanSessionMode, policy?: DuplicatePolicy): ScanSessionRecord {
    const next = transitionSessionState(createScanSession({ mode, duplicatePolicy: policy ?? this.session().duplicatePolicy, tenantId: this.session().tenantId }), 'ACTIVE');
    this.seqCounter = 0; this.session.set(next); this.lastEvent.set(null); this.lastResolution.set(null); this.persistSessionAsync(next);
    return next;
  }

  setMode(mode: ScanSessionMode): void { this.session.update(s => ({ ...s, mode, updatedAt: new Date().toISOString() })); }
  setDuplicatePolicy(policy: DuplicatePolicy): void { this.session.update(s => ({ ...s, duplicatePolicy: policy, updatedAt: new Date().toISOString() })); }

  /** O(1) instant camera-scan recorder avoiding indexFabric/knowledgeGraph rebuild on the UI thread. */
  recordVerifiedProductScan(product: { id: string; productCode: string; productName: string; unit?: string }, source: AisrpInputChannel, extra: AisrpProcessInputExtra & { explanation?: string } = {}): void {
    this.activeChannel.set(source);
    const cur = this.session(); const sequence = ++this.seqCounter;
    const event: RecognitionEvent = { eventId: `evt-${cur.id}-${sequence}-${++this.eventCounter}`, sessionId: cur.id, sequence, source, rawValue: product.productCode, normalizedValue: product.productCode, format: extra.format, timestamp: Date.now(), decodeDurationMs: extra.decodeDurationMs };
    const stage = source === 'label' ? 'exact_sku_mpn' as const : 'exact_identifier' as const;
    const evList = [{ stage, label: product.productCode, detail: extra.explanation || 'Doğrulandı', score: 0.99, verified: true }];
    const cand: ResolutionCandidate = { productId: product.id, productCode: product.productCode, productName: product.productName, unit: product.unit || 'Adet', score: 0.99, matchStage: stage, evidences: evList };
    const resolution: ProductResolutionResult = { eventId: event.eventId, status: 'exact_match', confidence: 0.99, matchedProductId: product.id, matchedProductCode: product.productCode, matchedProductName: product.productName, matchStage: stage, candidate: cand, competingCandidates: [], evidences: evList, aiUsed: false, indexPath: 'exact', latencyMs: extra.decodeDurationMs ?? 1, explanation: extra.explanation || `${product.productCode} eşleşti` };
    const outcome = applyRecognitionResult(cur, event, resolution);
    this.lastEvent.set(event); this.lastResolution.set(resolution);
    if (outcome.applied) { this.session.set(outcome.session); this.persistSessionAsync(outcome.session); }
    let t = recordResolutionMetric(this.telemetry(), resolution, extra.decodeDurationMs);
    if (outcome.duplicateSuppressed) t = recordDuplicateSuppressed(t, 1);
    this.telemetry.set(t);
  }

  processInput(source: AisrpInputChannel, rawValue: string, extra: AisrpProcessInputExtra = {}): ProductResolutionResult {
    this.activeChannel.set(source);
    const cur = this.session(); const isQr = source === 'qr' || extra.format === 'QR_CODE';
    const qr = isQr ? classifyQrPayload(rawValue) : undefined;
    const bc = !isQr && (source === 'barcode' || source === 'hid' || source === 'camera' || Boolean(extra.format)) ? validateBarcode(rawValue, extra.format) : undefined;
    const gs1 = qr?.gs1 ?? bc?.gs1 ?? parseGs1Payload(rawValue) ?? undefined;
    const sequence = ++this.seqCounter;
    const event: RecognitionEvent = { eventId: `evt-${cur.id}-${sequence}-${++this.eventCounter}`, sessionId: cur.id, sequence, source, rawValue, normalizedValue: qr?.stockCode ?? gs1?.gtin ?? bc?.canonicalValue ?? rawValue.trim(), format: extra.format ?? bc?.symbology, timestamp: Date.now(), gs1, qr, label: extra.label, decodeDurationMs: extra.decodeDurationMs };
    const resolution = resolveStockIdentity(event, { tenantId: cur.tenantId, fabric: this.indexFabric(), graph: this.knowledgeGraph(), feedbackRecords: this.feedbackList() });
    const outcome = applyRecognitionResult(cur, event, resolution);
    this.lastEvent.set(event); this.lastResolution.set(resolution);
    if (outcome.applied) { this.session.set(outcome.session); this.persistSessionAsync(outcome.session); }
    let t = recordResolutionMetric(this.telemetry(), resolution, extra.decodeDurationMs);
    if (outcome.duplicateSuppressed) t = recordDuplicateSuppressed(t, 1);
    if (!outcome.applied && outcome.rejectionReason === 'stale_sequence') t = recordStaleRejected(t, 1);
    this.telemetry.set(t);
    return resolution;
  }

  analyzeLabelText(rawText: string, source: AisrpInputChannel = 'label'): { label: LabelUnderstandingResult; resolution: ProductResolutionResult } {
    const label = understandProductLabel(rawText);
    return { label, resolution: this.processInput(source, label.stockCode ?? label.mpn ?? label.productName ?? rawText, { label }) };
  }

  runSemanticSearch(query: string): ResolutionCandidate[] {
    this.searchQuery.set(query);
    if (!query.trim()) { this.searchResults.set([]); return []; }
    const res = universalSemanticStockSearch(query, this.indexFabric(), { tenantId: this.session().tenantId, graph: this.knowledgeGraph(), feedbackRecords: this.feedbackList() });
    this.searchResults.set(res.candidates);
    return res.candidates;
  }

  getProductGraphContext(productId: string): AisrpProductGraphContext {
    const g = this.knowledgeGraph();
    return { ...getRelatedProductContext(g, productId), traversal: traverseProductRelations(g, makeGraphNodeId('Product', productId), { maxDepth: 2 }) };
  }

  confirmCandidateForItem(itemId: string, productId: string, learnAlias = false): boolean {
    const p = this.refCatalog.getById(productId);
    if (!p) return false;
    const item = this.session().items.find(i => i.id === itemId);
    const next = resolveUnresolvedItem(this.session(), itemId, { productId: p.id, productCode: p.productCode, productName: p.productName, unit: p.unit, explanation: 'Operatör tarafından aday listesinden onaylandı.' });
    this.session.set(next); this.persistSessionAsync(next);
    if (learnAlias && item?.productCode) {
      this.submitFeedback({ eventId: item.lastEventId, originalInput: item.productCode, recognitionOutput: p.productCode, candidateProductIds: [p.id], selectedProductId: p.id, addedAlias: item.productCode, reason: 'Operator confirmed candidate alias' });
    }
    return true;
  }

  updateItemQty(itemId: string, qty: number): void { const next = updateSessionItemQuantity(this.session(), itemId, qty); this.session.set(next); this.persistSessionAsync(next); }
  removeItem(itemId: string): void { const next = removeSessionItem(this.session(), itemId); this.session.set(next); this.persistSessionAsync(next); }
  undoLast(): void { const next = undoLastScan(this.session()); this.session.set(next); this.persistSessionAsync(next); }
  clearSession(): void { const cur = this.session(); this.startSession(cur.mode, cur.duplicatePolicy); }

  submitFeedback(input: Omit<FeedbackInput, 'tenantId'> & { tenantId?: string }): AisrpFeedbackRecord {
    const res = recordRecognitionFeedback(this.feedbackList(), { tenantId: this.session().tenantId, ...input });
    this.feedbackList.set(res.records);
    if (!res.deduplicated) {
      const nextCount = this.offlineQueueCount() + 1;
      this.offlineQueueCount.set(nextCount); this.telemetry.set(recordFeedbackMetric(this.telemetry(), nextCount));
      void this.localStore.init().then(() => this.localStore.enqueueOfflineOp({
        id: `op-${res.record.id}`, type: 'feedback', payload: { feedbackId: res.record.id, selectedProductId: res.record.selectedProductId ?? null }, createdAt: res.record.timestamp, attempts: 0
      }));
    }
    return res.record;
  }

  approveFeedback(feedbackId: string): ProductIdentifierRecord | null {
    const updated = approveFeedbackRecord(this.feedbackList(), feedbackId);
    this.feedbackList.set(updated);
    const approved = updated.find(f => f.id === feedbackId);
    if (!approved) return null;
    const { promoted } = promoteApprovedFeedbackToAlias(approved, this.identifierRegistry().records);
    if (promoted) this.customIdentifiers.update(list => [...list, promoted]);
    return promoted;
  }

  rollbackModel(modelId: string): AisrpModelRegistryEntry | null {
    const { registry, rolledBack } = rollbackModelVersion(this.models(), modelId);
    this.models.set(registry); return rolledBack;
  }

  async syncLocalCatalog(): Promise<number> {
    await this.localStore.init();
    const nowIso = new Date().toISOString();
    const entries = this.refCatalog.recognitionCatalog().map(p => toLocalCatalogEntry(p, [], nowIso));
    await this.localStore.applyDelta({ upserts: entries, deletes: [], cursor: `cur-${Date.now()}`, syncedAt: nowIso });
    const pending = (await this.localStore.getOfflineQueue()).length;
    this.localIndexSyncedAt.set(nowIso); this.offlineQueueCount.set(pending);
    this.telemetry.set(setOfflinePendingOps(this.telemetry(), pending));
    return entries.length;
  }

  async restorePersistedSession(sessionId?: string): Promise<ScanSessionRecord | null> {
    await this.localStore.init();
    const fromDb = sessionId ? await this.localStore.getSession(sessionId) : undefined;
    const fromLs = !fromDb && typeof globalThis.localStorage !== 'undefined' ? restoreSessionFromJson(globalThis.localStorage.getItem(LAST_SESSION_STORAGE_KEY) ?? '') : null;
    const restored = fromDb ?? fromLs;
    if (!restored) return null;
    this.session.set(restored); this.seqCounter = restored.lastSequence; return restored;
  }

  exportSessionJson(): string { return exportSessionAsJson(this.session()); }

  buildOperationDraft(opType: AisrpOperationType): AisrpOperationDraft {
    const ready = { ...transitionSessionState(this.session(), 'READY_FOR_OPERATION'), draftOperationType: opType };
    this.session.set(ready); this.persistSessionAsync(ready);
    const items = ready.items.filter(i => Boolean(i.productId));
    return { sessionId: ready.id, opType, createdAt: new Date().toISOString(), items, unresolvedCount: ready.items.length - items.length, totalQuantity: items.reduce((s, i) => s + i.quantity, 0) };
  }

  private persistSessionAsync(record: ScanSessionRecord): void {
    if (typeof globalThis.localStorage !== 'undefined') {
      try { globalThis.localStorage.setItem(LAST_SESSION_STORAGE_KEY, exportSessionAsJson(record)); } catch { /* ignore */ }
    }
    void this.localStore.init().then(() => this.localStore.saveSession(record));
  }
}
