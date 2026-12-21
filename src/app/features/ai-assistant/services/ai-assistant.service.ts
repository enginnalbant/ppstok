import { Injectable, computed, inject, signal } from '@angular/core';
import { OutboxDbService } from '../../../core/outbox/outbox-db.service';
import { AppStoreService } from '../../../core/state/app-store.service';
import type { AiChatAttachment, AiChatMessage, AiConversationSession, AiExecutionStep, AiRuntimeConfig, AiRuntimeProviderId } from '../../../models';
import { AI_PROVIDER_PRESETS } from '../../../models';
import { roleAllowsApprovalDecision } from '../engines/action-gateway.engine';
import { runDeterministicBiAnalysis } from '../engines/ai-bi-secondary.utils';
import { classifyBusinessIntent, type LiveBusinessSnapshot, serializeSnapshotForAgent } from '../engines/ai-intent-router.utils';
import { createEmptyAiSession, downloadSessionMarkdown, loadAiRuntime, loadAiSessions, readChatAttachment, saveAiRuntime, saveAiSessions } from '../engines/ai-session-storage.utils';
import { type AiServiceHealthResult, probeAiServiceHealth, streamRemoteAiChat } from '../engines/ai-sse-client.utils';
import { appendRagHitsToAnalysis, buildDecisionNotice, createRequisitionFromPayload } from '../engines/gateway-rag-storage.utils';
import { loadRepoTreeIndex, runRepoTreeBiAnalysis } from '../engines/repo-tree-knowledge.utils';
import { AiGatewayRagService } from './ai-gateway-rag.service';
import { AiAnalyticsLearningService } from './ai-analytics-learning.service';

@Injectable({ providedIn: 'root' })
export class AiAssistantService {
  private readonly store = inject(AppStoreService);
  private readonly outbox = inject(OutboxDbService);
  private readonly gatewayRag = inject(AiGatewayRagService);
  private readonly analyticsLearning = inject(AiAnalyticsLearningService);

  readonly sessions = signal<AiConversationSession[]>(loadAiSessions());
  readonly activeSessionId = signal<string>(this.sessions()[0]?.id || '');
  readonly runtimeConfig = signal<AiRuntimeConfig>(loadAiRuntime());
  readonly isStreaming = signal<boolean>(false);
  readonly liveSteps = signal<AiExecutionStep[]>([]);
  readonly healthResult = signal<AiServiceHealthResult | null>(null);
  readonly pendingAttachments = signal<AiChatAttachment[]>([]);
  readonly isRuntimePanelOpen = signal<boolean>(false);
  readonly actionNotice = signal<string | null>(null);

  readonly activeSession = computed<AiConversationSession>(() => this.sessions().find(s => s.id === this.activeSessionId()) || this.sessions()[0]);
  readonly activePreset = computed(() => AI_PROVIDER_PRESETS.find(p => p.id === this.runtimeConfig().provider) || AI_PROVIDER_PRESETS[0]);

  private persistSessions(next: AiConversationSession[]): void { this.sessions.set(next); saveAiSessions(next); }

  updateRuntime(patch: Partial<AiRuntimeConfig>): void {
    const next = { ...this.runtimeConfig(), ...patch };
    this.runtimeConfig.set(next);
    saveAiRuntime(next);
  }

  selectProvider(providerId: AiRuntimeProviderId): void {
    const preset = AI_PROVIDER_PRESETS.find(p => p.id === providerId);
    if (!preset) return;
    this.updateRuntime({ provider: providerId, modelName: preset.defaultModel, serviceBaseUrl: preset.defaultApiUrl || this.runtimeConfig().serviceBaseUrl });
    this.healthResult.set(null);
  }

  async testConnection(): Promise<void> {
    const cfg = this.runtimeConfig();
    this.healthResult.set(await probeAiServiceHealth(cfg.serviceBaseUrl, cfg.provider));
  }

  createNewSession(): void {
    const fresh = createEmptyAiSession();
    this.persistSessions([fresh, ...this.sessions()]);
    this.activeSessionId.set(fresh.id);
    this.pendingAttachments.set([]);
  }

  selectSession(id: string): void { this.activeSessionId.set(id); }

  deleteSession(id: string): void {
    const remaining = this.sessions().filter(s => s.id !== id);
    const next = remaining.length > 0 ? remaining : [createEmptyAiSession()];
    this.persistSessions(next);
    if (this.activeSessionId() === id) this.activeSessionId.set(next[0].id);
  }

  async addAttachment(file: File): Promise<void> {
    const item = await readChatAttachment(file);
    this.pendingAttachments.update(list => [...list.slice(0, 3), item]);
    this.gatewayRag.ingestDocument(item.fileName, item.mimeType, item.excerpt);
  }

  removeAttachment(id: string): void { this.pendingAttachments.update(list => list.filter(a => a.id !== id)); }

  async sendMessage(rawText: string): Promise<void> {
    const text = rawText.trim();
    if (!text || this.isStreaming()) return;
    const session = this.activeSession();
    const attachments = this.pendingAttachments();
    const cfg = this.runtimeConfig();
    const now = new Date().toISOString();

    const userMsg: AiChatMessage = {
      id: `msg_u_${Date.now().toString(36)}`, role: 'user', content: text, createdAt: now,
      providerUsed: cfg.provider, modelUsed: cfg.modelName,
      attachments: attachments.length > 0 ? [...attachments] : undefined
    };
    const nextTitle = session.messages.length === 0 ? (text.length > 44 ? `${text.slice(0, 44).replace(/\s+\S*$/, '')}…` : text) : session.title;
    this.replaceSession({ ...session, title: nextTitle, updatedAt: now, messages: [...session.messages, userMsg] });
    this.pendingAttachments.set([]);
    this.isStreaming.set(true);
    this.liveSteps.set([{ index: 1, toolName: 'router', label: 'Canlı işletme verileri inceleniyor', status: 'running' }]);

    const snap: LiveBusinessSnapshot = {
      stocks: this.store.stokKartlari(), orders: this.store.siparisler(), cariler: this.store.cariler(),
      cariMovements: this.store.cariMovements(), fasonIsler: this.store.subcontractingWorks(),
      quotations: this.store.invDb.purchaseQuotations(), requisitions: this.store.requisitions()
    };

    const intent = classifyBusinessIntent(text);
    const deterministic = intent === 'repo_architecture'
      ? runRepoTreeBiAnalysis(text, await loadRepoTreeIndex())
      : runDeterministicBiAnalysis(intent, snap, attachments);
    const activeRules = this.analyticsLearning.approvedRuleTexts();
    const ragHits = this.gatewayRag.searchDocuments(text, 3);
    const merged = appendRagHitsToAnalysis(deterministic.content, deterministic.steps, deterministic.citations ?? [], ragHits);
    let { content, steps } = merged;
    if (activeRules.length > 0) content += `\n\nAktif Öğrenilmiş Kurallar (${activeRules.length}): ${activeRules.slice(0, 4).join(' | ')}`;
    const citations = merged.citations;
    this.gatewayRag.recordExternalAudit('get_business_analytics', 'CHAT_ANALYZE', 'NOT_REQUIRED', `Sohbet analizi tamamlandı (${ragHits.length} RAG, ${activeRules.length} kural)`, { query: text.slice(0, 80) });

    let providerUsed: AiRuntimeProviderId = 'local_bi';
    let modelUsed = 'deterministic-bi-v1';
    if (cfg.provider !== 'local_bi' && cfg.serviceBaseUrl.trim()) {
      const streamed = await streamRemoteAiChat(cfg, { message: text, sessionId: session.id, liveSnapshot: serializeSnapshotForAgent(snap), learnedRules: activeRules }, step => this.liveSteps.update(curr => [...curr, step]), () => undefined);
      if (streamed.ok) {
        content = streamed.text;
        steps = streamed.steps.length > 0 ? streamed.steps : steps;
        providerUsed = cfg.provider;
        modelUsed = cfg.modelName;
      } else {
        content = cfg.autoFallbackToLocalBi ? `${content}\n\nNot: ${cfg.provider} servisine ulaşılamadığı için deterministik Yerel BI Motoru ile canlı veriden yanıt üretildi.` : `Yerel AI servisine (${cfg.provider}) bağlanılamadı: ${streamed.error || 'Bilinmeyen hata'}.`;
        if (!cfg.autoFallbackToLocalBi) { providerUsed = cfg.provider; modelUsed = cfg.modelName; }
      }
    }

    const assistantMsg: AiChatMessage = {
      id: `msg_a_${Date.now().toString(36)}`, role: 'assistant', content, createdAt: new Date().toISOString(),
      providerUsed, modelUsed, steps, kpis: deterministic.kpis, table: deterministic.table, chart: deterministic.chart, approval: deterministic.approval, citations
    };
    const latest = this.activeSession();
    this.replaceSession({ ...latest, updatedAt: assistantMsg.createdAt, messages: [...latest.messages, assistantMsg] });
    this.liveSteps.set([]);
    this.isStreaming.set(false);
  }

  async decideApproval(messageId: string, decision: 'APPROVED' | 'REJECTED'): Promise<void> {
    const session = this.activeSession();
    const target = session.messages.find(m => m.id === messageId)?.approval;
    if (!target || target.status !== 'PENDING_APPROVAL') return;
    if (!roleAllowsApprovalDecision(this.gatewayRag.activeRole())) {
      const msg = `RBAC Engeli: '${this.gatewayRag.activeRoleDef().label}' rolü sohbet onay kararını imzalayamaz.`;
      this.gatewayRag.recordExternalAudit('approve_purchase_order', `CHAT_${decision}`, 'DENIED', msg, target.payload);
      this.actionNotice.set(msg);
      return;
    }

    const reqItem = createRequisitionFromPayload('req_ai', 'AI Asistan (Onaylı)', 'Kritik', target.description, target.payload, 'AI Talebi');
    if (decision === 'APPROVED' && target.actionType === 'CREATE_PURCHASE_REQUEST') {
      try {
        await this.store.db.saveTalep(reqItem);
        await this.outbox.emitStandalone({ eventType: 'PurchaseRequestCreated', aggregateType: 'PurchaseRequest', aggregateId: reqItem.id, actor: 'AI Asistan (Onaylı)', payload: reqItem as unknown as Record<string, unknown> });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Kalıcı kayıt hatası';
        this.gatewayRag.recordExternalAudit('approve_purchase_order', 'CHAT_APPROVAL_FAILED', 'DENIED', `Kalıcı kayıt başarısız (${reqItem.id}): ${errMsg}`, target.payload);
        this.actionNotice.set(`Onay işlenemedi (${reqItem.id}): ${errMsg}. Lütfen tekrar deneyin.`);
        return;
      }
    }
    this.gatewayRag.recordExternalAudit('approve_purchase_order', `CHAT_${decision}`, decision, `${decision}: ${target.title}`, target.payload);
    this.actionNotice.set(buildDecisionNotice(target, decision, reqItem.productCode || 'AI-GENEL'));
    this.replaceSession({
      ...session, updatedAt: new Date().toISOString(),
      messages: session.messages.map(m => m.id === messageId && m.approval ? { ...m, approval: { ...m.approval, status: decision, decidedAt: new Date().toISOString() } } : m)
    });
  }

  recordFeedback(messageId: string, decision: 'ACCEPTED' | 'CORRECTED' | 'REJECTED', reason?: string): void {
    const session = this.activeSession();
    const idx = session.messages.findIndex(m => m.id === messageId);
    const msg = idx >= 0 ? session.messages[idx] : undefined;
    const prevUser = idx > 0 ? [...session.messages.slice(0, idx)].reverse().find(m => m.role === 'user') : undefined;
    this.analyticsLearning.recordChatFeedback(messageId, prevUser?.content || '', msg?.content || '', decision, reason);
    this.replaceSession({
      ...session, updatedAt: new Date().toISOString(),
      messages: session.messages.map(m => m.id === messageId ? { ...m, feedback: { decision, reason: reason?.trim() || undefined, recordedAt: new Date().toISOString() } } : m)
    });
    this.actionNotice.set('Geri bildiriminiz öğrenme kuyruğuna kaydedildi.');
  }

  exportSessionMarkdown(): void { downloadSessionMarkdown(this.activeSession()); }
  private replaceSession(updated: AiConversationSession): void { this.persistSessions(this.sessions().map(s => (s.id === updated.id ? updated : s))); }
}
