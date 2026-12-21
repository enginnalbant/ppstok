import { Injectable, computed, inject, signal } from '@angular/core';
import { OutboxDbService } from '../../../core/outbox/outbox-db.service';
import { AppStoreService } from '../../../core/state/app-store.service';
import type {
  AiUserRole,
  GatewayApprovalRecord,
  GatewayAuditEntry,
  RagDocumentChunk,
  RagDocumentRecord,
  RagSearchHit
} from '../../../models';
import {
  type CanonicalApiConfig,
  createGatewayAuditEntry,
  fetchCanonicalDocuments,
  postCanonicalDocumentIngest,
  postCanonicalDocumentVerify,
  searchCanonicalDocuments
} from '../engines/ai-backend-client.utils';
import {
  AI_ROLE_DEFINITIONS,
  type GatewayEvalResult,
  evaluateGatewayAuthorization,
  roleAllowsApprovalDecision
} from '../engines/action-gateway.engine';
import {
  GATEWAY_RAG_STORAGE_KEYS as KEYS,
  SAMPLE_SUPPLIER_QUOTE_DOC,
  createRequisitionFromPayload,
  loadStoredJson,
  saveStoredJson
} from '../engines/gateway-rag-storage.utils';
import { parseAndChunkDocument, searchRagChunks } from '../engines/rag-document.engine';

@Injectable({ providedIn: 'root' })
export class AiGatewayRagService {
  private readonly store = inject(AppStoreService);
  private readonly outbox = inject(OutboxDbService);
  private readonly executedIdempotencyKeys = new Set<string>();
  private canonicalApi: CanonicalApiConfig | null = null;

  readonly storageMode = signal<'CANONICAL_API' | 'LOCAL_OFFLINE_CACHE'>('LOCAL_OFFLINE_CACHE');
  readonly roleDefinitions = AI_ROLE_DEFINITIONS;
  readonly activeRole = signal<AiUserRole>(loadStoredJson<AiUserRole>(KEYS.role, 'procurement_manager'));
  readonly approvals = signal<GatewayApprovalRecord[]>(loadStoredJson<GatewayApprovalRecord[]>(KEYS.approvals, []));
  readonly auditLogs = signal<GatewayAuditEntry[]>(loadStoredJson<GatewayAuditEntry[]>(KEYS.audit, []));
  readonly documents = signal<RagDocumentRecord[]>(loadStoredJson<RagDocumentRecord[]>(KEYS.docs, []));
  readonly chunks = signal<RagDocumentChunk[]>(loadStoredJson<RagDocumentChunk[]>(KEYS.chunks, []));
  readonly lastSearchHits = signal<RagSearchHit[]>([]);
  readonly lastSearchQuery = signal<string>('');
  readonly statusBanner = signal<string | null>(null);

  configureCanonicalApi(cfg: CanonicalApiConfig | null): void {
    this.canonicalApi = cfg;
    this.storageMode.set(cfg ? 'CANONICAL_API' : 'LOCAL_OFFLINE_CACHE');
  }

  readonly activeRoleDef = computed(() => AI_ROLE_DEFINITIONS.find(r => r.id === this.activeRole()) ?? AI_ROLE_DEFINITIONS[0]);
  readonly pendingApprovalsCount = computed(() => this.approvals().filter(a => a.status === 'PENDING_APPROVAL').length);
  readonly verifiedDocsCount = computed(() => this.documents().filter(d => d.verificationStatus === 'VERIFIED').length);

  /** UI view/demo preference only; never grants server-side authority (ADR-004). */
  setRole(role: AiUserRole): void {
    this.activeRole.set(role);
    saveStoredJson(KEYS.role, role);
    this.statusBanner.set(`UI görünüm rolü '${this.activeRoleDef().label}' olarak güncellendi (yetki sunucuda doğrulanır).`);
  }

  authorizeAction(toolName: string, title: string, description: string, parameters: Record<string, unknown>): GatewayEvalResult {
    const res = evaluateGatewayAuthorization({ userId: `user_${this.activeRole()}`, role: this.activeRole(), toolName, title, description, parameters });
    this.appendAudit(res.audit);
    if (res.approval) {
      const next = [res.approval, ...this.approvals()].slice(0, 100);
      this.approvals.set(next);
      saveStoredJson(KEYS.approvals, next);
    }
    this.statusBanner.set(res.reason);
    return res;
  }

  recordExternalAudit(toolName: string, action: string, approvalStatus: GatewayAuditEntry['approvalStatus'], summary: string, parameters: Record<string, unknown>): void {
    this.appendAudit(createGatewayAuditEntry(this.activeRole(), toolName, action, approvalStatus, summary, parameters));
  }

  async decideApproval(id: string, decision: 'APPROVED' | 'REJECTED'): Promise<void> {
    const target = this.approvals().find(a => a.id === id);
    if (!target || target.status !== 'PENDING_APPROVAL') return;
    if (!roleAllowsApprovalDecision(this.activeRole())) {
      const msg = `RBAC Engeli: '${this.activeRoleDef().label}' rolü onay kararını imzalayamaz.`;
      this.recordExternalAudit(target.toolName, `APPROVAL_${decision}`, 'DENIED', msg, target.parameters);
      this.statusBanner.set(msg);
      return;
    }
    if (decision === 'APPROVED') {
      try {
        await this.executeCoreMutation(target);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Core DB yazma hatası';
        const failMsg = `Onay işlenemedi (${target.id}): ${errMsg}. Kayıt yeniden denenebilir durumda bırakıldı.`;
        this.recordExternalAudit(target.toolName, 'APPROVAL_EXECUTION_FAILED', 'DENIED', failMsg, target.parameters);
        this.statusBanner.set(failMsg);
        return;
      }
    }

    const updated = this.approvals().map(a =>
      a.id === id ? { ...a, status: decision, decidedAt: new Date().toISOString(), decidedBy: `user_${this.activeRole()}` } : a
    );
    this.approvals.set(updated);
    saveStoredJson(KEYS.approvals, updated);

    const summary = decision === 'APPROVED' ? `Onaylandı ve Core DB'ye işlendi (${target.title})` : `Kullanıcı tarafından reddedildi (${target.title})`;
    this.recordExternalAudit(target.toolName, `APPROVAL_${decision}`, decision, summary, target.parameters);
    this.statusBanner.set(summary);
  }

  ingestDocument(fileName: string, mimeType: string, rawText: string): RagDocumentRecord {
    const parsed = parseAndChunkDocument({ fileName, mimeType, rawText, uploadedBy: `user_${this.activeRole()}` });
    const docs = [parsed.document, ...this.documents()].slice(0, 40);
    const chunks = [...parsed.chunks, ...this.chunks()].slice(0, 600);
    this.documents.set(docs);
    this.chunks.set(chunks);
    saveStoredJson(KEYS.docs, docs);
    saveStoredJson(KEYS.chunks, chunks);
    this.recordExternalAudit('search_documents', 'RAG_INGEST', 'NOT_REQUIRED', `Belge indekslendi (PENDING_VERIFICATION): ${fileName}`, { pages: parsed.document.pageCount });
    this.statusBanner.set(`${fileName} (${parsed.document.pageCount} sayfa, ${parsed.document.chunkCount} parça) doğrulama kuyruğuna alındı.`);
    return parsed.document;
  }

  loadSampleSupplierQuote(): RagDocumentRecord {
    return this.ingestDocument(SAMPLE_SUPPLIER_QUOTE_DOC.fileName, SAMPLE_SUPPLIER_QUOTE_DOC.mimeType, SAMPLE_SUPPLIER_QUOTE_DOC.rawText);
  }

  async verifyDocument(docId: string, status: 'VERIFIED' | 'REJECTED'): Promise<void> {
    const target = this.documents().find(d => d.id === docId);
    if (!target) return;
    const docs = this.documents().map(d =>
      d.id === docId ? { ...d, verificationStatus: status, verifiedAt: new Date().toISOString(), verifiedBy: `user_${this.activeRole()}` } : d
    );
    this.documents.set(docs);
    saveStoredJson(KEYS.docs, docs);
    if (status === 'VERIFIED') {
      try {
        await this.outbox.emitStandalone({
          eventType: 'SupplierQuoteReceived',
          aggregateType: 'SupplierQuote',
          aggregateId: docId,
          actor: `Gateway (${this.activeRole()})`,
          payload: { fileName: target.fileName, extractedRows: target.extractedRows.length }
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Outbox olayı yazılamadı';
        this.recordExternalAudit('search_documents', 'RAG_OUTBOX_FAILED', 'DENIED', msg, { docId });
        this.statusBanner.set(`Belge doğrulandı ancak outbox olayı yazılamadı: ${msg}`);
        return;
      }
    }
    this.recordExternalAudit('search_documents', `RAG_${status}`, 'NOT_REQUIRED', `Belge doğrulama durumu: ${status} (${target.fileName})`, { docId });
    this.statusBanner.set(`${target.fileName} durumu '${status}' olarak güncellendi.`);
  }

  searchDocuments(query: string, topK = 5, policy?: { scopeId?: string; verifiedOnly?: boolean; maxAgeHours?: number }): RagSearchHit[] {
    const hits = searchRagChunks(this.chunks(), this.documents(), query, topK, { role: this.activeRole(), ...policy });
    this.lastSearchQuery.set(query);
    this.lastSearchHits.set(hits);
    return hits;
  }

  async syncCanonicalDocuments(): Promise<boolean> {
    if (!this.canonicalApi) return false;
    const res = await fetchCanonicalDocuments(this.canonicalApi);
    if (!res.ok || !res.data) { this.storageMode.set('LOCAL_OFFLINE_CACHE'); this.statusBanner.set(`RAG API erişilemedi (${res.error}); yerel önbellek aktif.`); return false; }
    this.storageMode.set('CANONICAL_API'); this.documents.set(res.data.documents); saveStoredJson(KEYS.docs, res.data.documents); return true;
  }

  async ingestDocumentRemote(fileName: string, mimeType: string, rawText: string): Promise<RagDocumentRecord> {
    if (this.canonicalApi) {
      const res = await postCanonicalDocumentIngest(this.canonicalApi, { fileName, mimeType, rawText });
      if (res.ok && res.data) { this.storageMode.set('CANONICAL_API'); this.documents.update(d => [res.data!.document, ...d].slice(0, 40)); return res.data.document; }
      this.storageMode.set('LOCAL_OFFLINE_CACHE'); this.statusBanner.set(`Canonical RAG yazma başarısız (${res.error}); çevrimdışı önbelleğe alındı.`);
    }
    return this.ingestDocument(fileName, mimeType, rawText);
  }

  async searchDocumentsRemote(query: string, topK = 5, verifiedOnly = false): Promise<RagSearchHit[]> {
    if (this.canonicalApi) {
      const res = await searchCanonicalDocuments(this.canonicalApi, query, topK, verifiedOnly);
      if (res.ok && res.data) { this.storageMode.set('CANONICAL_API'); this.lastSearchQuery.set(query); this.lastSearchHits.set(res.data.matches); return res.data.matches; }
      this.storageMode.set('LOCAL_OFFLINE_CACHE');
    }
    return this.searchDocuments(query, topK, { verifiedOnly });
  }

  async verifyDocumentRemote(docId: string, status: 'VERIFIED' | 'REJECTED'): Promise<void> {
    if (this.canonicalApi) {
      const res = await postCanonicalDocumentVerify(this.canonicalApi, docId, status);
      if (!res.ok) { this.statusBanner.set(`Sunucu belge doğrulaması başarısız: ${res.error}`); return; }
      this.storageMode.set('CANONICAL_API');
    }
    await this.verifyDocument(docId, status);
  }

  private async executeCoreMutation(record: GatewayApprovalRecord): Promise<void> {
    const idemKey = `gw:${record.toolName}:${record.id}`;
    if (this.executedIdempotencyKeys.has(idemKey)) return;
    if (record.toolName === 'approve_purchase_order' || record.toolName === 'submit_supplier_order') {
      await this.store.db.saveTalep(createRequisitionFromPayload('req_gw', `Gateway (${record.requestedRole})`, 'Normal', record.description, record.parameters, record.title));
    }
    await this.outbox.emitStandalone({ eventType: 'PurchaseRequestCreated', aggregateType: 'PurchaseRequest', aggregateId: record.id, actor: `Gateway (${this.activeRole()})`, payload: { toolName: record.toolName, idempotencyKey: idemKey, ...record.parameters } });
    this.executedIdempotencyKeys.add(idemKey);
  }

  private appendAudit(entry: GatewayAuditEntry): void {
    const next = [entry, ...this.auditLogs()].slice(0, 300);
    this.auditLogs.set(next);
    saveStoredJson(KEYS.audit, next);
  }
}
