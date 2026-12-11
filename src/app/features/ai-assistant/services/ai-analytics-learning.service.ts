import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import type {
  AiEvaluationRunRecord,
  AiFeedbackLogRecord,
  AiLearnedRuleRecord,
  AiMemoryRecord,
  AiModelVersionRecord,
  GeneratedReportRecord,
  LearnedRuleStatus,
  ReportTemplateId
} from '../../../models';
import type { LiveBusinessSnapshot } from '../engines/ai-intent-router.utils';
import { buildStructuredReport, computeAnalyticsDashboard } from '../engines/bi-analytics-forecast.engine';
import { exportDatasetAsExcel, exportDatasetAsPdf } from '../engines/document-report-export.utils';
import { loadStoredJson, saveStoredJson } from '../engines/gateway-rag-storage.utils';
import {
  DEFAULT_MODEL_VERSIONS,
  buildUnslothQloraJsonl,
  deriveCandidateRuleFromFeedback,
  runDeterministicEvaluationSuite
} from '../engines/learning-evaluation.engine';
import { AiGatewayRagService } from './ai-gateway-rag.service';

const K = {
  reports: 'siparis_ai_reports_v1',
  memories: 'siparis_ai_memories_v1',
  feedback: 'siparis_ai_feedback_v1',
  rules: 'siparis_ai_learned_rules_v1',
  models: 'siparis_ai_model_versions_v1',
  evals: 'siparis_ai_eval_runs_v1'
} as const;

@Injectable({ providedIn: 'root' })
export class AiAnalyticsLearningService {
  private readonly store = inject(AppStoreService);
  private readonly gateway = inject(AiGatewayRagService);

  readonly selectedTemplate = signal<ReportTemplateId>('critical_stock_forecast');
  readonly reportHistory = signal<GeneratedReportRecord[]>(loadStoredJson<GeneratedReportRecord[]>(K.reports, []));
  readonly memories = signal<AiMemoryRecord[]>(loadStoredJson<AiMemoryRecord[]>(K.memories, []));
  readonly feedbacks = signal<AiFeedbackLogRecord[]>(loadStoredJson<AiFeedbackLogRecord[]>(K.feedback, []));
  readonly learnedRules = signal<AiLearnedRuleRecord[]>(loadStoredJson<AiLearnedRuleRecord[]>(K.rules, []));
  readonly modelVersions = signal<AiModelVersionRecord[]>(loadStoredJson<AiModelVersionRecord[]>(K.models, [...DEFAULT_MODEL_VERSIONS]));
  readonly evalRuns = signal<AiEvaluationRunRecord[]>(loadStoredJson<AiEvaluationRunRecord[]>(K.evals, []));
  readonly statusBanner = signal<string | null>(null);

  readonly liveSnapshot = computed<LiveBusinessSnapshot>(() => ({
    stocks: this.store.stokKartlari(),
    orders: this.store.siparisler(),
    cariler: this.store.cariler(),
    cariMovements: this.store.cariMovements(),
    fasonIsler: this.store.subcontractingWorks(),
    quotations: this.store.invDb.purchaseQuotations(),
    requisitions: this.store.requisitions()
  }));

  readonly dashboard = computed(() => computeAnalyticsDashboard(this.liveSnapshot()));
  readonly activeReportPreview = computed(() => buildStructuredReport(this.selectedTemplate(), this.liveSnapshot(), this.dashboard()));
  readonly approvedRuleTexts = computed(() => this.learnedRules().filter(r => r.status === 'APPROVED').map(r => r.ruleText));
  readonly pendingCandidatesCount = computed(() => this.learnedRules().filter(r => r.status === 'CANDIDATE').length);
  readonly activeModel = computed(() => this.modelVersions().find(m => m.isCurrent) ?? this.modelVersions()[0]);

  async downloadPdfReport(): Promise<void> {
    const dataset = this.activeReportPreview();
    const rec = await exportDatasetAsPdf(dataset);
    this.saveReport(rec);
    this.gateway.recordExternalAudit('create_pdf_report', 'EXPORT_PDF', 'NOT_REQUIRED', `Türkçe PDF oluşturuldu: ${rec.fileName}`, { rows: rec.rowCount });
    this.statusBanner.set(`PDF raporu indirildi: ${rec.fileName}`);
  }

  downloadExcelReport(): void {
    const dataset = this.activeReportPreview();
    const rec = exportDatasetAsExcel(dataset);
    this.saveReport(rec);
    this.gateway.recordExternalAudit('create_excel_report', 'EXPORT_EXCEL', 'NOT_REQUIRED', `Excel (.xlsx) oluşturuldu: ${rec.fileName}`, { rows: rec.rowCount });
    this.statusBanner.set(`Excel raporu indirildi: ${rec.fileName}`);
  }

  recordChatFeedback(messageId: string, promptText: string, responseExcerpt: string, decision: 'ACCEPTED' | 'CORRECTED' | 'REJECTED', reason?: string): void {
    const fb: AiFeedbackLogRecord = {
      id: `fb_${Date.now().toString(36)}`, messageId, promptText, responseExcerpt: responseExcerpt.slice(0, 260),
      decision, reason: reason?.trim() || undefined, createdAt: new Date().toISOString()
    };
    const nextFb = [fb, ...this.feedbacks()].slice(0, 120);
    this.feedbacks.set(nextFb);
    saveStoredJson(K.feedback, nextFb);

    const cand = deriveCandidateRuleFromFeedback(fb, this.learnedRules());
    if (cand) {
      const nextRules = [cand, ...this.learnedRules()].slice(0, 80);
      this.learnedRules.set(nextRules);
      saveStoredJson(K.rules, nextRules);
      this.addMemoryEntry('BEHAVIORAL', cand.domain, cand.ruleText, false);
      this.statusBanner.set(`Geri bildirim kaydedildi ve '${cand.ruleCode}' aday kural olarak açıldı.`);
    } else {
      this.statusBanner.set('Geri bildiriminiz değerlendirme havuzuna kaydedildi.');
    }
  }

  addRuleOrPreference(ruleText: string, domain: AiLearnedRuleRecord['domain'] = 'PROCUREMENT'): void {
    const clean = ruleText.trim();
    if (!clean) return;
    const rule: AiLearnedRuleRecord = {
      id: `rule_${Date.now().toString(36)}`, ruleCode: `LR_${String(this.learnedRules().length + 1).padStart(3, '0')}`,
      domain, ruleText: clean, evidenceCount: 1, confidenceScore: 0.85, status: 'CANDIDATE', createdAt: new Date().toISOString()
    };
    const next = [rule, ...this.learnedRules()].slice(0, 80);
    this.learnedRules.set(next);
    saveStoredJson(K.rules, next);
    this.addMemoryEntry('LONG_TERM', domain, clean, false);
    this.statusBanner.set(`Yeni öğrenme adayı eklendi (${rule.ruleCode}). Kullanım için onaylayın.`);
  }

  setRuleStatus(ruleId: string, status: LearnedRuleStatus): void {
    const next = this.learnedRules().map(r => r.id === ruleId ? { ...r, status, updatedAt: new Date().toISOString() } : r);
    this.learnedRules.set(next);
    saveStoredJson(K.rules, next);
    this.statusBanner.set(`Kural durumu '${status}' olarak güncellendi.`);
  }

  deleteMemory(id: string): void {
    const next = this.memories().filter(m => m.id !== id);
    this.memories.set(next);
    saveStoredJson(K.memories, next);
    this.statusBanner.set('Hafıza kaydı kaldırıldı.');
  }

  downloadQloraDataset(): void {
    const jsonl = buildUnslothQloraJsonl(this.feedbacks(), this.learnedRules());
    if (!jsonl || typeof document === 'undefined') {
      this.statusBanner.set('Dışa aktarılacak onaylı kural veya geri bildirim henüz yok.');
      return;
    }
    const blob = new Blob([jsonl], { type: 'application/jsonl;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `siparis_ai_qlora_${new Date().toISOString().slice(0, 10)}.jsonl`;
    a.click();
    URL.revokeObjectURL(url);
    this.statusBanner.set('Unsloth / PEFT QLoRA eğitim veri seti (.jsonl) indirildi.');
  }

  runEvaluation(modelId: string, simulateRegression = false): AiEvaluationRunRecord {
    const model = this.modelVersions().find(m => m.id === modelId) ?? this.activeModel();
    const run = runDeterministicEvaluationSuite(model, this.liveSnapshot(), simulateRegression);
    const next = [run, ...this.evalRuns()].slice(0, 30);
    this.evalRuns.set(next);
    saveStoredJson(K.evals, next);
    this.statusBanner.set(`${model.versionTag} değerlendirme sonucu: ${run.passedCases}/${run.totalCases} (%${Math.round(run.accuracyScore * 100)}) — ${run.meetsGate ? 'EŞİK GEÇİLDİ' : 'REDDEDİLDİ'}`);
    return run;
  }

  switchModelVersion(modelId: string): void {
    const latestRun = this.evalRuns().find(r => r.modelVersionId === modelId);
    const target = this.modelVersions().find(m => m.id === modelId);
    if (!target) return;
    if (target.status === 'CANDIDATE' && (!latestRun || !latestRun.meetsGate)) {
      this.statusBanner.set('Engellendi (Guide §10.4): Aday model sürümü önce 8-görev değerlendirme eşiğini (%85+) geçmelidir.');
      return;
    }
    const next = this.modelVersions().map(m => ({ ...m, isCurrent: m.id === modelId, status: (m.id === modelId ? 'ACTIVE' : 'ARCHIVED') as AiModelVersionRecord['status'] }));
    this.modelVersions.set(next);
    saveStoredJson(K.models, next);
    this.statusBanner.set(`Aktif model sürümü '${target.modelName} (${target.versionTag})' olarak değiştirildi.`);
  }

  private addMemoryEntry(layer: AiMemoryRecord['layer'], category: string, summary: string, isVerified: boolean): void {
    const next = [{ id: `mem_${Date.now().toString(36)}`, layer, category, summary, isVerified, createdAt: new Date().toISOString() }, ...this.memories()].slice(0, 80);
    this.memories.set(next);
    saveStoredJson(K.memories, next);
  }

  private saveReport(rec: GeneratedReportRecord): void {
    const next = [rec, ...this.reportHistory()].slice(0, 30);
    this.reportHistory.set(next);
    saveStoredJson(K.reports, next);
  }
}
