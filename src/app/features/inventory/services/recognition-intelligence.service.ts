import { Injectable, computed, inject, signal } from '@angular/core';
import { auditCatalogRecognitionQuality, type CatalogRecognitionAuditReport } from '../../../core/recognition/catalog-coverage-audit.utils';
import { buildCatalogRecognitionIndex, type CatalogRecognitionIndex } from '../../../core/recognition/catalog-recognition-index.utils';
import { matchRecognitionObservation } from '../../../core/recognition/recognition-matcher.utils';
import {
  appendBoundedRecognitionHistory,
  loadRecognitionLearningStore,
  recordVerifiedAliasLearning,
  saveRecognitionLearningStore,
  transitionRecognitionState
} from '../../../core/recognition/recognition-state-machine.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import type {
  ConfirmedAliasEntry,
  RecognitionHistoryEntry,
  RecognitionLifecycleState,
  RecognitionObservationInput,
  RecognitionOperationContext,
  StokKarti,
  UnifiedRecognitionResult,
  UnmatchedRecognitionEntry
} from '../../../models';

@Injectable({ providedIn: 'root' })
export class RecognitionIntelligenceService {
  private readonly store = inject(AppStoreService);
  private readonly initialLearning = loadRecognitionLearningStore();

  readonly lifecycleState = signal<RecognitionLifecycleState>('READY');
  readonly verifiedAliases = signal<ConfirmedAliasEntry[]>(this.initialLearning.aliases);
  readonly history = signal<RecognitionHistoryEntry[]>(this.initialLearning.history);
  readonly lastResult = signal<UnifiedRecognitionResult | null>(null);
  readonly unmatchedQueue = signal<UnmatchedRecognitionEntry[]>([]);

  readonly catalogIndex = computed<CatalogRecognitionIndex>(() =>
    buildCatalogRecognitionIndex(
      this.store.stokKartlari(),
      this.store.invDb.supplierParts(),
      this.verifiedAliases()
    )
  );

  readonly catalogAudit = computed<CatalogRecognitionAuditReport>(() =>
    auditCatalogRecognitionQuality(this.store.stokKartlari(), this.store.invDb.supplierParts())
  );

  transitionTo(next: RecognitionLifecycleState): void {
    const res = transitionRecognitionState(this.lifecycleState(), next);
    if (res.allowed) this.lifecycleState.set(res.state);
  }

  evaluateObservation(
    obs: RecognitionObservationInput,
    context: RecognitionOperationContext,
    barcodePrefix = 'INV-'
  ): UnifiedRecognitionResult {
    this.transitionTo('MATCHING');
    const result = matchRecognitionObservation(obs, this.catalogIndex(), context, barcodePrefix);
    this.lastResult.set(result);
    this.lifecycleState.set(result.state);
    this.recordHistoryEntry(result, result.winner?.part, false);

    if (result.decision === 'LOW_CONFIDENCE_UNMATCHED') {
      this.enqueueUnmatched(result, obs.ocrText || '', context.operationType);
    }
    return result;
  }

  confirmCandidateSelection(
    part: StokKarti,
    options: { learnAlias?: boolean; approvedBy?: string; supplierId?: string } = {}
  ): { aliasSaved: boolean; aliasConflict?: string } {
    const res = this.lastResult();
    let aliasSaved = false;
    let aliasConflict: string | undefined;

    if (options.learnAlias && res) {
      const rawInput = res.detectedBarcode || res.detectedProductCode;
      if (rawInput) {
        const learned = recordVerifiedAliasLearning(this.verifiedAliases(), {
          rawValue: rawInput,
          partId: part.id,
          productCode: part.productCode,
          approvedBy: options.approvedBy || 'Envanter Yöneticisi',
          supplierId: options.supplierId
        });
        if (learned.conflictPartId) {
          aliasConflict = 'Bu kod zaten başka bir stok kartı için onaylı alias olarak kayıtlı.';
        } else if (learned.entry) {
          this.verifiedAliases.set(learned.aliases);
          saveRecognitionLearningStore({ aliases: learned.aliases, history: this.history() });
          aliasSaved = true;
        }
      }
    }

    if (res) this.recordHistoryEntry(res, part, true);
    this.lastResult.set(null);
    this.lifecycleState.set('COMMITTED');
    return { aliasSaved, aliasConflict };
  }

  clearPendingResult(): void {
    this.lastResult.set(null);
    this.lifecycleState.set('READY');
  }

  dismissUnmatchedItem(id: string): void {
    this.unmatchedQueue.update(list => list.filter(item => item.id !== id));
  }

  private enqueueUnmatched(
    result: UnifiedRecognitionResult,
    ocrText: string,
    operationType: RecognitionOperationContext['operationType']
  ): void {
    const entry: UnmatchedRecognitionEntry = {
      id: `unm_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
      timestampIso: new Date().toISOString(),
      operationType,
      detectedBarcode: result.detectedBarcode,
      detectedProductCode: result.detectedProductCode,
      detectedName: result.detectedName,
      ocrText: ocrText.slice(0, 240),
      failureReason: result.explanation,
      riskLevel: result.riskLevel,
      topCandidates: result.candidates.slice(0, 3)
    };
    this.unmatchedQueue.update(list => [entry, ...list].slice(0, 25));
  }

  private recordHistoryEntry(result: UnifiedRecognitionResult, part: StokKarti | undefined, userCorrected: boolean): void {
    const entry: RecognitionHistoryEntry = {
      id: `hist_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
      observationId: result.observationId,
      timestampIso: new Date().toISOString(),
      decision: result.decision,
      confidence: result.confidence,
      riskLevel: result.riskLevel,
      selectedPartId: part?.id,
      selectedProductCode: part?.productCode,
      userCorrected,
      explanation: result.explanation
    };
    const nextHistory = appendBoundedRecognitionHistory(this.history(), entry);
    this.history.set(nextHistory);
    saveRecognitionLearningStore({ aliases: this.verifiedAliases(), history: nextHistory });
  }
}
