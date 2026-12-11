import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type {
  PiClassificationResult,
  PiEvaluationReport,
  PiFeedbackEvent,
  PiModelEntry,
  PiProductAnalysis,
  PiProductInput,
  PiTerminologyRule,
  PiVerifiedExample
} from '../../models';
import {
  analyzePiProduct,
  BASE_TERMINOLOGY_RULES,
  buildPiKnowledgeGraph,
  classifyPiProduct,
  DEFAULT_PI_MODELS,
  discoverPiFamilies,
  runPiEvaluationBenchmark,
  SEED_CATALOG_PRODUCTS
} from '../domain/product-intelligence';
import { AppStoreService } from '../state/app-store.service';
import { isWasmReady } from '../wasm/wasm-engine';
import { PiGovernanceService } from './pi-governance.service';
import { PiPortCatalogService } from './pi-port-catalog.service';
import { loadPiState, savePiState } from './pi-storage.utils';

@Injectable({ providedIn: 'root' })
export class ProductIntelligenceService {
  private readonly store = inject(AppStoreService);
  readonly governance = inject(PiGovernanceService);
  readonly portCatalog = inject(PiPortCatalogService);

  readonly terminology = signal<PiTerminologyRule[]>([...BASE_TERMINOLOGY_RULES]);
  readonly feedbackLog = signal<PiFeedbackEvent[]>([]);
  readonly verifiedExamples = signal<PiVerifiedExample[]>([]);
  readonly rejectedKeys = signal<string[]>([]);
  readonly models = signal<PiModelEntry[]>([...DEFAULT_PI_MODELS]);
  readonly apiEndpointUrl = signal<string>('http://localhost:8088/api/v1/intelligence');
  readonly lastEvaluation = signal<PiEvaluationReport | null>(null);
  readonly activeAnalysis = signal<PiProductAnalysis | null>(null);
  readonly activeClassification = signal<PiClassificationResult | null>(null);
  readonly classificationOverrides = signal<Record<string, { approvalState: PiClassificationResult['approvalState']; approvedCategory?: string }>>({});

  readonly catalogInputs = computed<PiProductInput[]>(() => {
    const live = this.store.stokKartlari();
    if (live.length === 0) return SEED_CATALOG_PRODUCTS;
    return live.map(s => ({
      productId: s.id, productName: s.productName, description: s.description || s.specs || undefined,
      sku: s.sku || s.productCode, barcode: s.barcode, manufacturer: s.manufacturer, existingCategory: s.category, stockQty: s.initialQty
    }));
  });

  readonly classifications = computed<PiClassificationResult[]>(() => {
    const cats = this.governance.categories();
    const policy = this.governance.policy();
    const rules = this.terminology();
    const verified = this.verifiedExamples();
    const overrides = this.classificationOverrides();
    return this.catalogInputs().map(input => {
      const base = classifyPiProduct(input, cats, policy, rules, verified);
      const ov = overrides[input.productId];
      return ov ? { ...base, approvalState: ov.approvalState, approvedCategory: ov.approvedCategory } : base;
    });
  });

  readonly discoveredFamilies = computed(() =>
    discoverPiFamilies(this.catalogInputs(), this.governance.categories(), this.governance.policy(), this.terminology())
  );
  readonly knowledgeEdges = computed(() =>
    buildPiKnowledgeGraph(this.classifications(), this.governance.categories(), this.terminology())
  );
  readonly runtimeStatusLabel = computed(() => (isWasmReady() ? 'Rust WASM + Yerel Yedek Aktif' : 'Hibrit Deterministik Çekirdek Aktif'));

  readonly overviewStats = computed(() => {
    const items = this.classifications();
    const evalRep = this.lastEvaluation();
    return {
      analyzedCount: items.length,
      classifiedCount: items.filter(i => i.proposedCategory !== null || i.approvalState === 'APPROVED' || i.approvalState === 'CORRECTED').length,
      unclassifiedCount: items.filter(i => i.decision === 'UNCLASSIFIED' && i.approvalState === 'PENDING').length,
      pendingApprovalCount: items.filter(i => i.approvalState === 'PENDING').length,
      conflictCount: items.filter(i => i.conflictDetected).length,
      duplicateProposalCount: this.governance.duplicateAlerts().length,
      accuracyPct: evalRep ? Math.round(evalRep.identityAccuracy * 100) : 100
    };
  });

  constructor() {
    const saved = loadPiState();
    if (saved?.terminology?.length) this.terminology.set(saved.terminology);
    if (saved?.feedback?.length) this.feedbackLog.set(saved.feedback);
    if (saved?.verifiedExamples?.length) this.verifiedExamples.set(saved.verifiedExamples);
    if (saved?.rejectedKeys?.length) this.rejectedKeys.set(saved.rejectedKeys);
    if (saved?.apiEndpointUrl) this.apiEndpointUrl.set(saved.apiEndpointUrl);

    this.runEvaluation();
    this.analyzeCustomProduct({
      productId: 'inspector-default',
      productName: 'Bombe Başlı Paslanmaz Çelik Vida M8x30 DIN 7985',
      description: 'A2 kalite metrik makine vidası'
    });

    effect(() => {
      savePiState({
        categories: this.governance.categories(),
        snapshots: this.governance.snapshots(),
        policy: this.governance.policy(),
        terminology: this.terminology(),
        feedback: this.feedbackLog(),
        verifiedExamples: this.verifiedExamples(),
        rejectedKeys: this.rejectedKeys(),
        auditEvents: this.governance.auditEvents(),
        apiEndpointUrl: this.apiEndpointUrl()
      });
    });
  }

  suggestForProduct(input: PiProductInput): PiClassificationResult {
    return classifyPiProduct(input, this.governance.categories(), this.governance.policy(), this.terminology(), this.verifiedExamples());
  }

  analyzeCustomProduct(input: PiProductInput): { analysis: PiProductAnalysis; classification: PiClassificationResult } {
    const analysis = analyzePiProduct(input, this.terminology());
    const classification = this.suggestForProduct(input);
    this.activeAnalysis.set(analysis);
    this.activeClassification.set(classification);
    return { analysis, classification };
  }

  submitFeedback(
    item: PiClassificationResult,
    userDecision: 'APPROVED' | 'CORRECTED' | 'REJECTED',
    correctedCategory: string | null = null,
    reason = ''
  ): void {
    const finalCat = userDecision === 'CORRECTED' ? correctedCategory : userDecision === 'APPROVED' ? item.proposedCategory : null;
    const event: PiFeedbackEvent = {
      id: `fb-${Date.now().toString(36)}`,
      productId: item.productId,
      productName: item.productName,
      originalCategory: item.proposedCategory,
      userDecision,
      correctedCategory: finalCat,
      reason: reason.trim() || (userDecision === 'APPROVED' ? 'Kullanıcı tarafından doğrulandı' : 'Manuel inceleme kararı'),
      modelVersion: item.modelVersion,
      ruleVersion: item.ruleVersion,
      timestamp: new Date().toISOString()
    };

    this.feedbackLog.update(list => [event, ...list]);
    this.classificationOverrides.update(map => ({
      ...map,
      [item.productId]: { approvalState: userDecision, approvedCategory: finalCat ?? undefined }
    }));

    if ((userDecision === 'APPROVED' || userDecision === 'CORRECTED') && finalCat) {
      this.verifiedExamples.update(list => [
        {
          id: `vx-${Date.now().toString(36)}`,
          productId: item.productId,
          productName: item.productName,
          productIdentity: item.productIdentity,
          categoryName: finalCat,
          status: 'VERIFIED',
          sourceFeedbackId: event.id,
          timestamp: event.timestamp
        },
        ...list.filter(x => x.productId !== item.productId)
      ]);
      const realStock = this.store.stokKartlari().find(s => s.id === item.productId);
      if (realStock) void this.store.db.saveStok({ ...realStock, category: finalCat });
    } else if (userDecision === 'REJECTED') {
      this.rejectedKeys.update(list => [`${item.productId}:${item.proposedCategory ?? 'none'}`, ...list]);
    }

    this.governance.appendAudit('FEEDBACK_RECORDED', item.productId, `${item.productName} -> ${userDecision} (${finalCat ?? 'Sınıflandırılmadı'})`, 'CATALOG_REVIEWER');
    this.governance.notify(`${item.productName} için karar kaydedildi (${userDecision}).`);
  }

  batchApproveEligible(): number {
    const eligible = this.classifications().filter(c => c.approvalState === 'PENDING' && c.decision === 'AUTO_APPROVAL_ELIGIBLE' && !c.conflictDetected);
    for (const item of eligible) this.submitFeedback(item, 'APPROVED', null, 'Toplu yüksek güven onayı');
    return eligible.length;
  }

  addVerifiedTerminology(alias: string, canonical: string, semanticType: PiTerminologyRule['semanticType'], family: string, language: PiTerminologyRule['language']): void {
    const cleanAlias = alias.trim().toLowerCase();
    if (!cleanAlias || !canonical.trim()) return;
    const rule: PiTerminologyRule = {
      id: `t-user-${Date.now().toString(36)}`,
      alias: cleanAlias,
      canonical: canonical.trim(),
      semanticType,
      family: family.trim() || 'General',
      language,
      status: 'VERIFIED'
    };
    this.terminology.update(list => [rule, ...list]);
    this.governance.appendAudit('TERMINOLOGY_LEARNED', rule.id, `'${rule.alias}' -> '${rule.canonical}' (${rule.semanticType}) doğrulanmış hafızaya eklendi.`);
    this.governance.notify(`Terminoloji kuralı '${rule.alias}' doğrulandı.`);
  }

  runEvaluation(): PiEvaluationReport {
    const feedbackTotal = this.feedbackLog().length;
    const corrections = this.feedbackLog().filter(f => f.userDecision === 'CORRECTED').length;
    const corrRate = feedbackTotal > 0 ? corrections / feedbackTotal : 0.04;
    const report = runPiEvaluationBenchmark(this.governance.policy(), this.terminology(), this.governance.categories(), corrRate);
    this.lastEvaluation.set(report);
    this.governance.appendAudit('EVALUATION_RUN', report.runId, `Senaryo A-G kıyaslaması: %${Math.round(report.identityAccuracy * 100)} kimlik doğruluğu.`, 'SYSTEM');
    return report;
  }
}
