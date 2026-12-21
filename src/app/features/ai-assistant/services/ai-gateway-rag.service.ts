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
    this.appendAudit({
      id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      userId: `user_${this.activeRole()}`,
      role: this.activeRole(),
      toolName,
      action,
      approvalStatus,
      summary,
      parametersPreview: JSON.stringify(parameters).slice(0, 140),
      correlationId: `corr_${Date.now().toString(36)}`,
      occurredAt: new Date().toISOString(),
      immutable: true
    });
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
      } catch { /* keep offline deterministic */ }
    }
    this.recordExternalAudit('search_documents', `RAG_${status}`, 'NOT_REQUIRED', `Belge doğrulama durumu: ${status} (${target.fileName})`, { docId });
    this.statusBanner.set(`${target.fileName} durumu '${status}' olarak güncellendi.`);
  }

  searchDocuments(query: string, topK = 5, policy?: { scopeId?: string; verifiedOnly?: boolean; maxAgeHours?: number }): RagSearchHit[] {
    const hits = searchRagChunks(this.chunks(), this.documents(), query, topK, {
      role: this.activeRole(),
      ...policy
    });
    this.lastSearchQuery.set(query);
    this.lastSearchHits.set(hits);
    return hits;
  }

  private async executeCoreMutation(record: GatewayApprovalRecord): Promise<void> {
    const idemKey = `gw:${record.toolName}:${record.id}`;
    if (this.executedIdempotencyKeys.has(idemKey)) return;
    if (record.toolName === 'approve_purchase_order' || record.toolName === 'submit_supplier_order') {
      const reqItem = createRequisitionFromPayload('req_gw', `Gateway (${record.requestedRole})`, 'Normal', record.description, record.parameters, record.title);
      await this.store.db.saveTalep(reqItem);
    }
    await this.outbox.emitStandalone({
      eventType: 'PurchaseRequestCreated',
      aggregateType: 'PurchaseRequest',
      aggregateId: record.id,
      actor: `Gateway (${this.activeRole()})`,
      payload: { toolName: record.toolName, idempotencyKey: idemKey, ...record.parameters }
    });
    this.executedIdempotencyKeys.add(idemKey);
  }

  private appendAudit(entry: GatewayAuditEntry): void {
    const next = [entry, ...this.auditLogs()].slice(0, 300);
    this.auditLogs.set(next);
    saveStoredJson(KEYS.audit, next);
  }
}
