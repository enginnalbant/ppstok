import { Injectable, computed, inject, signal } from '@angular/core';
import { AisrpCameraService, type CameraDetectionEvent } from './aisrp-camera.service';
import { AisrpPlatformService } from './aisrp-platform.service';
import { AisrpReferenceCatalogService } from './aisrp-reference-catalog.service';
import { canonicalSku } from '../recognition/visual-signal-parser.utils';
import { matchVisualStockObservation, type VisualLabelObservation, type VisualMatchResult } from '../recognition/visual-stock-matcher.utils';
import { BARCOPRO_LABEL_TEMPLATE } from '../vision/barcopro-label-layout.utils';
import type { OcrPreprocessFilter } from '../vision/ocr-preprocessor.utils';
import { classifyCameraScene, type SceneUnderstanding } from '../vision/scene-classifier.utils';
import { buildAiComparisonReport, buildLivePipelineStages, type AiComparisonReport, type PipelineStageStatus } from '../intelligence/ai-evidence-comparator.utils';
import {
  DiagnosticSessionTracker, INITIAL_STAGE_METRICS, appendDiagnosticTrace, buildActionableDiagnosticMessage,
  recordStageMetric, type DiagnosticStage, type DiagnosticStatus, type DiagnosticTraceEntry, type StagePerformanceMetrics,
} from '../intelligence/pipeline-diagnostics.utils';
import {
  beginRecognitionAttempt, canStartRecognitionAttempt, createLockMachine, isAttemptCurrent,
  isSessionEpochCurrent, transitionLifecycle, transitionToLockError, transitionToLocked,
  transitionToMatchFound, unlockLockMachine, type LockMachineSnapshot, type ScanLifecycleState,
} from '../sessions/lock-state-machine.utils';
import { createPresenceState, observeEmptyFrame, observeFrameDetection, resetPresenceState } from '../sessions/presence-fsm.utils';
import type { ScanPresenceState, StokKarti } from '../../../models';

export type CameraScanMode = 'auto_smart' | 'barcode_fast' | 'label_ocr' | 'deep_ai_inspect';

@Injectable({ providedIn: 'root' })
export class AisrpVisualOrchestratorService {
  private readonly refCatalog = inject(AisrpReferenceCatalogService); private readonly camera = inject(AisrpCameraService); private readonly platform = inject(AisrpPlatformService);
  readonly scanMode = signal<CameraScanMode>('auto_smart'); readonly aiObserverEnabled = signal(true);
  readonly ocrFilter = signal<OcrPreprocessFilter>('sharpen_contrast'); readonly rotationDeg = signal<0 | 90 | 180 | 270>(0);
  readonly isFrozen = signal(false); readonly isScanPaused = signal(false); readonly isObservingFrame = signal(false);
  readonly lastObservation = signal<VisualLabelObservation | null>(null); readonly lastVisualMatch = signal<VisualMatchResult | null>(null);
  readonly lockMachine = signal<LockMachineSnapshot>(createLockMachine());
  readonly scanLifecycle = computed<ScanLifecycleState>(() => this.lockMachine().lifecycle);
  readonly singleLockedProduct = computed<StokKarti | null>(() => this.lockMachine().lockedProduct);
  readonly activePopupProductId = signal<string | null>(null); readonly sequentialToast = signal<string | null>(null);
  readonly multiScanModalOpen = signal(false); readonly entryReportModalOpen = signal(false); readonly scanPulseSeq = signal(0);
  readonly diagnosticTrace = signal<readonly DiagnosticTraceEntry[]>([]); readonly stageMetrics = signal<StagePerformanceMetrics>(INITIAL_STAGE_METRICS);
  readonly activeTemplate = BARCOPRO_LABEL_TEMPLATE;

  private observerTimer: ReturnType<typeof setInterval> | null = null;
  private tracker = new DiagnosticSessionTracker();
  private seqPresence: ScanPresenceState = createPresenceState();

  readonly approvedAliasesMap = computed<Map<string, string>>(() => {
    const map = new Map<string, string>();
    for (const fb of this.platform.feedbackList()) {
      if (fb.verificationStatus !== 'verified' || !fb.selectedProductId) continue;
      const prod = this.refCatalog.getById(fb.selectedProductId);
      const key = (fb.addedAlias ?? fb.originalInput)?.trim();
      if (prod && key) map.set(canonicalSku(key), canonicalSku(prod.productCode));
    }
    return map;
  });

  readonly sceneUnderstanding = computed<SceneUnderstanding>(() => {
    const o = this.lastObservation();
    return classifyCameraScene({ quality: this.camera.lastQualityReport(), layoutDetected: o?.layoutDetected, codeText: o?.codeText, nameText: o?.nameText, barcodeValue: o?.barcodeValue, rawFrameText: o?.rawFrameText });
  });

  readonly comparisonReport = computed<AiComparisonReport | null>(() => { const o = this.lastObservation(); const m = this.lastVisualMatch(); return o && m ? buildAiComparisonReport(o, m) : null; });

  readonly pipelineStages = computed<PipelineStageStatus[]>(() => buildLivePipelineStages({
    cameraActive: this.camera.isActive(), isBlurry: Boolean(this.camera.lastQualityReport()?.isBlurry),
    isObserving: this.isObservingFrame(), obs: this.lastObservation(), match: this.lastVisualMatch(),
    sessionMode: this.platform.session().mode, lockState: this.lockMachine(), scanPaused: this.isScanPaused(),
  }));

  setScanMode(mode: CameraScanMode): void { this.scanMode.set(mode); this.aiObserverEnabled.set(mode !== 'barcode_fast'); if (mode === 'deep_ai_inspect') this.ocrFilter.set('auto_otsu'); }
  toggleFreeze(): void { if (!this.isFrozen()) this.pauseCurrentAttempt('PAUSED'); else this.resumeAfterUserAction(); }
  cycleRotation(): void { const order: readonly (0 | 90 | 180 | 270)[] = [0, 90, 180, 270]; this.rotationDeg.set(order[(order.indexOf(this.rotationDeg()) + 1) % order.length]); }
  pauseCurrentAttempt(state: 'PAUSED' | 'REVIEW_REQUIRED' | 'SINGLE_RESULT_OPEN' = 'PAUSED'): void { this.isScanPaused.set(true); this.isFrozen.set(true); this.lockMachine.set(transitionLifecycle(this.lockMachine(), state, true)); this.camera.pauseRecognition(state === 'PAUSED'); }
  openProductPopup(productId: string): void { this.activePopupProductId.set(productId); this.pauseCurrentAttempt('SINGLE_RESULT_OPEN'); }
  closeProductPopupAndResume(): void { this.activePopupProductId.set(null); this.resumeAfterUserAction(); }
  unlockSingleScan(): void { this.resumeAfterUserAction(); }

  resumeAfterUserAction(): void {
    this.lockMachine.set(unlockLockMachine(this.lockMachine(), this.camera.isActive() ? 'SCANNING' : 'IDLE'));
    this.lastVisualMatch.set(null); this.lastObservation.set(null); this.activePopupProductId.set(null);
    this.isScanPaused.set(false); this.isFrozen.set(false); this.seqPresence = resetPresenceState();
    this.camera.resumeRecognition();
  }

  setSessionModeWithRoi(mode: 'single' | 'sequential'): void {
    this.platform.setMode(mode);
    if (mode === 'sequential') this.platform.setDuplicatePolicy('unique_product');
    this.camera.scanRegionPreset.set(mode === 'single' ? 'single_10x3' : 'multi_10x6');
    this.seqPresence = resetPresenceState();
    if (mode === 'sequential' && (this.singleLockedProduct() || this.isScanPaused())) this.resumeAfterUserAction();
  }

  startLiveObserver(): void {
    this.stopLiveObserver(); this.tracker = new DiagnosticSessionTracker(); this.seqPresence = resetPresenceState();
    this.lockMachine.set(createLockMachine(this.lockMachine().sessionEpoch + 1, 'SCANNING'));
    this.isScanPaused.set(false); this.isFrozen.set(false);
    if (this.platform.session().mode === 'sequential') this.platform.setDuplicatePolicy('unique_product');
    if (typeof setInterval === 'undefined') return;
    this.camera.scanRegionPreset.set(this.platform.session().mode === 'single' ? 'single_10x3' : 'multi_10x6');
    this.observerTimer = setInterval(() => {
      if (!this.aiObserverEnabled() || this.scanMode() === 'barcode_fast' || !this.camera.isActive() || this.isObservingFrame() || this.isScanPaused() || !canStartRecognitionAttempt(this.lockMachine()) || this.camera.lastQualityReport()?.isBlurry) return;
      void this.observeLiveFrame(undefined, false);
    }, 650);
  }

  stopLiveObserver(): void {
    if (this.observerTimer) { clearInterval(this.observerTimer); this.observerTimer = null; }
    this.lockMachine.set(unlockLockMachine(this.lockMachine(), 'IDLE'));
    this.isScanPaused.set(false); this.seqPresence = resetPresenceState();
    if (this.isFrozen()) { this.isFrozen.set(false); this.camera.resumeRecognition(); }
  }

  handleCameraBarcode(ev: CameraDetectionEvent): void {
    if (this.isScanPaused() || !canStartRecognitionAttempt(this.lockMachine()) || this.activePopupProductId()) return;
    const frameId = this.tracker.nextFrameId();
    this.recordTrace(frameId, 'AisrpCameraService', ev.backend === 'native_barcode_detector' ? 'native_decode' : 'zxing_decode', ev.decodeDurationMs, 'success', `Barkod çözüldü (${ev.symbology}): ${ev.rawValue}`);
    const obs: VisualLabelObservation = { barcodeValue: ev.rawValue, layoutDetected: true, passUsed: 'barcode_only', durationMs: ev.decodeDurationMs, timestampMs: Date.now() };
    const match = this.evaluateObservation(obs, frameId);
    if (match.autoSelectAllowed && match.selected) {
      const d = buildActionableDiagnosticMessage('OCR_SKIPPED_BY_BARCODE', match.validBarcode ?? ev.rawValue);
      this.recordTrace(frameId, 'AisrpVisualOrchestrator', 'ocr_recognize', 0, 'skipped', d.messageTr, undefined, d.recoveryTr);
      this.dispatchIfVerified(match, ev.symbology === 'QR_CODE' ? 'qr' : 'barcode', frameId, ev.symbology, ev.decodeDurationMs);
    } else if (match.hasConflict || match.candidates.length > 0) { this.pauseCurrentAttempt('REVIEW_REQUIRED'); }
    else if (match.tier === 'no_match' && this.scanMode() !== 'barcode_fast') {
      const d = buildActionableDiagnosticMessage('BARCODE_NO_MATCH');
      this.recordTrace(frameId, 'AisrpVisualOrchestrator', 'catalog_lookup', 0, 'warning', d.messageTr, 'BARCODE_NO_MATCH', d.recoveryTr);
      void this.observeLiveFrame(ev.rawValue, false);
    }
  }

  async observeLiveFrame(barcodeHint?: string, manual = true): Promise<VisualMatchResult | null> {
    if (!this.camera.isActive()) return null;
    if (manual && (this.singleLockedProduct() || this.isScanPaused())) this.resumeAfterUserAction();
    if (!manual && (this.isScanPaused() || !canStartRecognitionAttempt(this.lockMachine()))) return null;
    if (this.isObservingFrame()) { if (!manual) return null; await new Promise(r => setTimeout(r, 200)); if (this.isObservingFrame()) return this.lastVisualMatch(); }
    const started = beginRecognitionAttempt(this.lockMachine()); const epoch = started.snapshot.sessionEpoch; const attemptId = started.attemptId; const frameId = this.tracker.nextFrameId();
    this.lockMachine.set(started.snapshot); this.isObservingFrame.set(true);
    try {
      const obs = await this.camera.captureLabelObservation({
        barcodeValue: barcodeHint, filter: this.ocrFilter(), rotationDeg: this.rotationDeg(),
        deepMode: manual || this.scanMode() === 'deep_ai_inspect', stopAfterCode: true, roiPreCropped: true,
        isStale: () => !isAttemptCurrent(this.lockMachine(), attemptId, epoch),
      });
      if (!obs || !isAttemptCurrent(this.lockMachine(), attemptId, epoch)) return null;
      if (obs.ocrWorkerInitMs) this.recordTrace(frameId, 'TesseractWorker', 'ocr_worker_init', obs.ocrWorkerInitMs, obs.ocrError ? 'failure' : 'success', obs.ocrError ?? 'OCR çalışanı hazır');
      if (obs.labelLocalizeMs !== undefined) {
        const fb = buildActionableDiagnosticMessage('LABEL_BOUNDARY_FALLBACK');
        this.recordTrace(frameId, 'LabelDetector', 'label_localize', obs.labelLocalizeMs, 'success', obs.layoutDetected ? `Etiket bölgesi kilitlendi (${obs.detectedRegionCount ?? 1})` : fb.messageTr, undefined, obs.layoutDetected ? undefined : fb.recoveryTr);
      }
      this.recordTrace(frameId, 'RoiOcrEngine', 'ocr_recognize', obs.durationMs ?? 0, obs.ocrError ? 'failure' : 'success', obs.ocrError ?? (obs.codeText ? `Kod: ${obs.codeText}` : obs.nameText ? 'Ürün adı okundu' : 'Karede etiket metni yok'));
      const match = this.evaluateObservation(obs, frameId);
      if (match.autoSelectAllowed && match.selected) this.dispatchIfVerified(match, 'label', frameId);
      else if (match.candidates.length > 0 || match.hasConflict) this.pauseCurrentAttempt('REVIEW_REQUIRED');
      else { this.seqPresence = observeEmptyFrame(this.seqPresence, { absentFramesToRearm: 2 }).state; if (isSessionEpochCurrent(this.lockMachine(), epoch)) this.lockMachine.set(transitionLifecycle(this.lockMachine(), 'SCANNING', true)); }
      return match;
    } finally { this.isObservingFrame.set(false); }
  }

  evaluateObservation(obs: VisualLabelObservation, frameId = this.tracker.nextFrameId()): VisualMatchResult {
    this.lastObservation.set(obs);
    if (obs.ocrError) {
      this.lockMachine.set(transitionToLockError(this.lockMachine(), obs.ocrError));
      const errRes: VisualMatchResult = { tier: 'no_match', outcome: 'NO_MATCH', matchedStage: 'none', selected: null, candidates: [], autoSelectAllowed: false, hasConflict: false, extractedCode: null, extractedName: null, validBarcode: null, explanation: `OCR motor hatası: ${obs.ocrError}` };
      this.lastVisualMatch.set(errRes); return errRes;
    }
    const t0 = Date.now();
    const match = matchVisualStockObservation(obs, this.refCatalog.recognitionCatalog(), this.approvedAliasesMap());
    this.recordTrace(frameId, 'VisualStockMatcher', 'product_match', Date.now() - t0, match.selected ? 'success' : match.hasConflict ? 'warning' : 'skipped', match.explanation);
    this.lastVisualMatch.set(match); return match;
  }

  confirmVisualCandidate(product: StokKarti, learnAlias = true): void {
    const frameId = this.tracker.nextFrameId(); const obs = this.lastObservation();
    const rawKey = obs?.codeText ?? obs?.barcodeValue ?? obs?.nameText ?? product.productCode;
    const t0 = Date.now();
    this.platform.recordVerifiedProductScan(product, 'label', { explanation: `Operatör onayı: ${product.productCode}` });
    if (this.platform.session().mode === 'single') {
      const base = this.lockMachine().state === 'LOCKED' ? unlockLockMachine(this.lockMachine()) : this.lockMachine();
      this.lockMachine.set(transitionToLocked(base, product, 'operator_confirmed', this.lastVisualMatch()?.matchedStage ?? 'name', `op-${Date.now()}`).snapshot);
      this.openProductPopup(product.id);
    } else { this.sequentialToast.set(`+ Onaylandı: ${product.productCode} · ${product.productName}`); this.resumeAfterUserAction(); }
    this.recordTrace(frameId, 'AisrpVisualOrchestrator', 'session_dispatch', Date.now() - t0, 'success', `Operatör onayıyla seçildi: ${product.productCode}`);
    if (learnAlias && rawKey && canonicalSku(rawKey) !== canonicalSku(product.productCode)) {
      const fb = this.platform.submitFeedback({ eventId: `vis-${Date.now()}`, originalInput: rawKey, recognitionOutput: product.productCode, candidateProductIds: [product.id], selectedProductId: product.id, addedAlias: rawKey, reason: 'Operatör AI görsel adayını doğruladı' });
      this.platform.approveFeedback(fb.id);
    }
  }

  private dispatchIfVerified(match: VisualMatchResult, channel: 'label' | 'barcode' | 'qr', frameId: number, format?: CameraDetectionEvent['symbology'], decodeDurationMs?: number): void {
    if (!match.autoSelectAllowed || !match.selected) return;
    const mode = this.platform.session().mode; const eventId = `disp-${frameId}-${Date.now()}`;
    if (mode === 'single') {
      if (this.lockMachine().state === 'LOCKED' || this.activePopupProductId()) return;
      const t0 = Date.now();
      this.lockMachine.set(transitionToMatchFound(this.lockMachine(), match.matchedStage ?? 'barcode', eventId));
      this.lockMachine.set(transitionToLocked(this.lockMachine(), match.selected, 'auto', match.matchedStage ?? 'barcode', eventId).snapshot);
      // Open popup IMMEDIATELY before recording session telemetry (<5ms perceived latency!)
      this.openProductPopup(match.selected.id);
      this.scanPulseSeq.update(n => n + 1);
      this.platform.recordVerifiedProductScan(match.selected, channel, { format, decodeDurationMs, explanation: match.explanation });
      this.recordTrace(frameId, 'AisrpVisualOrchestrator', 'session_dispatch', Date.now() - t0, 'success', `${match.selected.productCode} anında açıldı`);
      return;
    }
    const pres = observeFrameDetection(this.seqPresence, match.selected.id, Date.now(), { absentFramesToRearm: 2 }); this.seqPresence = pres.state;
    if (!pres.shouldEmit) { this.sequentialToast.set(`Aynı ürün karede sabit: ${match.selected.productCode} (klon engellendi)`); return; }
    const alreadyInSession = this.platform.session().items.some(i => i.productId === match.selected!.id);
    const t0 = Date.now();
    this.platform.recordVerifiedProductScan(match.selected, channel, { format, decodeDurationMs, explanation: match.explanation });
    this.scanPulseSeq.update(n => n + 1);
    this.lockMachine.set(transitionLifecycle(this.lockMachine(), 'WAITING_FOR_NEXT_PRODUCT', true));
    const dupSuppressed = alreadyInSession && this.platform.session().duplicatePolicy === 'unique_product';
    this.sequentialToast.set(dupSuppressed ? `Zaten listede: ${match.selected.productCode} (klon engellendi)` : `+ Listeye eklendi: ${match.selected.productCode} · ${match.selected.productName}`);
    this.recordTrace(frameId, 'AisrpVisualOrchestrator', 'session_dispatch', Date.now() - t0, 'success', `${match.selected.productCode} çoklu oturuma işlendi`);
  }

  private recordTrace(frameId: number, component: string, stage: DiagnosticStage, durationMs: number, status: DiagnosticStatus, message: string, errorCode?: string, recoveryAction?: string): void {
    const entry = this.tracker.createEntry({ frameId, component, processingStage: stage, durationMs, status, errorCode, errorMessage: message, recoveryAction });
    this.diagnosticTrace.update(list => appendDiagnosticTrace(list, entry)); this.stageMetrics.update(m => recordStageMetric(m, stage, durationMs));
  }
}
