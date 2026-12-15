import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../state/app-store.service';
import { AisrpCameraService, type CameraDetectionEvent } from './aisrp-camera.service';
import { AisrpPlatformService } from './aisrp-platform.service';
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
  createLockMachine, isSessionEpochCurrent, transitionToLockError, transitionToLocked,
  transitionToMatchFound, transitionToRecognizing, unlockLockMachine, type LockMachineSnapshot,
} from '../sessions/lock-state-machine.utils';
import { createPresenceState, observeEmptyFrame, observeFrameDetection, resetPresenceState } from '../sessions/presence-fsm.utils';
import type { ScanPresenceState, StokKarti } from '../../../models';

export type CameraScanMode = 'auto_smart' | 'barcode_fast' | 'label_ocr' | 'deep_ai_inspect';

@Injectable({ providedIn: 'root' })
export class AisrpVisualOrchestratorService {
  private readonly store = inject(AppStoreService);
  private readonly camera = inject(AisrpCameraService);
  private readonly platform = inject(AisrpPlatformService);

  readonly scanMode = signal<CameraScanMode>('auto_smart'); readonly aiObserverEnabled = signal(true);
  readonly ocrFilter = signal<OcrPreprocessFilter>('sharpen_contrast'); readonly rotationDeg = signal<0 | 90 | 180 | 270>(0);
  readonly isFrozen = signal(false); readonly isObservingFrame = signal(false);
  readonly lastObservation = signal<VisualLabelObservation | null>(null); readonly lastVisualMatch = signal<VisualMatchResult | null>(null);
  readonly lockMachine = signal<LockMachineSnapshot>(createLockMachine());
  readonly singleLockedProduct = computed<StokKarti | null>(() => this.lockMachine().lockedProduct);
  readonly sequentialToast = signal<string | null>(null);
  readonly diagnosticTrace = signal<readonly DiagnosticTraceEntry[]>([]);
  readonly stageMetrics = signal<StagePerformanceMetrics>(INITIAL_STAGE_METRICS);
  readonly activeTemplate = BARCOPRO_LABEL_TEMPLATE;

  private observerTimer: ReturnType<typeof setInterval> | null = null;
  private tracker = new DiagnosticSessionTracker();
  private seqPresence: ScanPresenceState = createPresenceState();

  readonly approvedAliasesMap = computed<Map<string, string>>(() => {
    const map = new Map<string, string>();
    for (const fb of this.platform.feedbackList()) {
      if (fb.verificationStatus !== 'verified' || !fb.selectedProductId) continue;
      const prod = this.store.stokKartlari().find(p => p.id === fb.selectedProductId);
      const key = (fb.addedAlias ?? fb.originalInput)?.trim();
      if (prod && key) map.set(canonicalSku(key), canonicalSku(prod.productCode));
    }
    return map;
  });

  readonly sceneUnderstanding = computed<SceneUnderstanding>(() => {
    const o = this.lastObservation();
    return classifyCameraScene({ quality: this.camera.lastQualityReport(), layoutDetected: o?.layoutDetected, codeText: o?.codeText, nameText: o?.nameText, barcodeValue: o?.barcodeValue, rawFrameText: o?.rawFrameText });
  });

  readonly comparisonReport = computed<AiComparisonReport | null>(() => {
    const o = this.lastObservation(); const m = this.lastVisualMatch();
    return o && m ? buildAiComparisonReport(o, m) : null;
  });

  readonly pipelineStages = computed<PipelineStageStatus[]>(() => buildLivePipelineStages({
    cameraActive: this.camera.isActive(), isBlurry: Boolean(this.camera.lastQualityReport()?.isBlurry),
    isObserving: this.isObservingFrame(), obs: this.lastObservation(), match: this.lastVisualMatch(),
    sessionMode: this.platform.session().mode, lockState: this.lockMachine(),
  }));

  setScanMode(mode: CameraScanMode): void { this.scanMode.set(mode); this.aiObserverEnabled.set(mode !== 'barcode_fast'); if (mode === 'deep_ai_inspect') this.ocrFilter.set('auto_otsu'); }
  toggleFreeze(): void { const next = !this.isFrozen(); this.isFrozen.set(next); this.camera.setFrameFrozen(next); }
  cycleRotation(): void { const order: readonly (0 | 90 | 180 | 270)[] = [0, 90, 180, 270]; this.rotationDeg.set(order[(order.indexOf(this.rotationDeg()) + 1) % order.length]); }

  unlockSingleScan(): void {
    this.lockMachine.set(unlockLockMachine(this.lockMachine())); this.lastVisualMatch.set(null); this.seqPresence = resetPresenceState();
    if (this.isFrozen()) this.toggleFreeze();
  }

  setSessionModeWithRoi(mode: 'single' | 'sequential'): void {
    this.platform.setMode(mode); this.camera.scanRegionPreset.set(mode === 'single' ? 'single_10x3' : 'multi_10x6');
    this.seqPresence = resetPresenceState(); if (mode === 'sequential' && this.singleLockedProduct()) this.unlockSingleScan();
  }

  startLiveObserver(): void {
    this.stopLiveObserver(); this.tracker = new DiagnosticSessionTracker(); this.seqPresence = resetPresenceState();
    this.lockMachine.set(createLockMachine(this.lockMachine().sessionEpoch + 1));
    if (typeof setInterval === 'undefined') return;
    this.camera.scanRegionPreset.set(this.platform.session().mode === 'single' ? 'single_10x3' : 'multi_10x6');
    this.observerTimer = setInterval(() => {
      if (!this.aiObserverEnabled() || this.scanMode() === 'barcode_fast' || !this.camera.isActive() || this.isObservingFrame() || this.isFrozen() || this.singleLockedProduct() || this.camera.lastQualityReport()?.isBlurry) return;
      void this.observeLiveFrame(undefined, false);
    }, 950);
  }

  stopLiveObserver(): void {
    if (this.observerTimer) { clearInterval(this.observerTimer); this.observerTimer = null; }
    this.lockMachine.set(unlockLockMachine(this.lockMachine())); this.seqPresence = resetPresenceState();
    if (this.isFrozen()) { this.isFrozen.set(false); this.camera.setFrameFrozen(false); }
  }

  handleCameraBarcode(ev: CameraDetectionEvent): void {
    if (this.lockMachine().state === 'LOCKED') return;
    const frameId = this.tracker.nextFrameId();
    this.recordTrace(frameId, 'AisrpCameraService', ev.backend === 'native_barcode_detector' ? 'native_decode' : 'zxing_decode', ev.decodeDurationMs, 'success', `Barkod çözüldü (${ev.symbology}): ${ev.rawValue}`);
    const obs: VisualLabelObservation = { barcodeValue: ev.rawValue, layoutDetected: true, passUsed: 'barcode_only', durationMs: ev.decodeDurationMs, timestampMs: Date.now() };
    const match = this.evaluateObservation(obs, frameId);
    if (match.autoSelectAllowed && match.selected) {
      const d = buildActionableDiagnosticMessage('OCR_SKIPPED_BY_BARCODE', match.validBarcode ?? ev.rawValue);
      this.recordTrace(frameId, 'AisrpVisualOrchestrator', 'ocr_recognize', 0, 'skipped', d.messageTr, undefined, d.recoveryTr);
      this.dispatchIfVerified(match, obs, ev.symbology === 'QR_CODE' ? 'qr' : 'barcode', frameId, ev.symbology, ev.decodeDurationMs);
    } else if (match.tier === 'no_match' && this.scanMode() !== 'barcode_fast') {
      const d = buildActionableDiagnosticMessage('BARCODE_NO_MATCH');
      this.recordTrace(frameId, 'AisrpVisualOrchestrator', 'catalog_lookup', 0, 'warning', d.messageTr, 'BARCODE_NO_MATCH', d.recoveryTr);
      void this.observeLiveFrame(ev.rawValue, false);
    }
  }

  async observeLiveFrame(barcodeHint?: string, manual = true): Promise<VisualMatchResult | null> {
    if (!this.camera.isActive()) return null;
    if (manual && this.singleLockedProduct()) this.unlockSingleScan();
    if (this.isObservingFrame()) { if (!manual) return null; await new Promise(r => setTimeout(r, 250)); if (this.isObservingFrame()) return this.lastVisualMatch(); }
    const epoch = this.lockMachine().sessionEpoch; const frameId = this.tracker.nextFrameId();
    this.lockMachine.set(transitionToRecognizing(this.lockMachine())); this.isObservingFrame.set(true);
    try {
      const obs = await this.camera.captureLabelObservation({
        barcodeValue: barcodeHint, filter: this.ocrFilter(), rotationDeg: this.rotationDeg(),
        deepMode: manual || this.scanMode() === 'deep_ai_inspect', stopAfterCode: true, roiPreCropped: true,
        isStale: () => !isSessionEpochCurrent(this.lockMachine(), epoch),
      });
      if (!obs || !isSessionEpochCurrent(this.lockMachine(), epoch)) return null;
      if (obs.ocrWorkerInitMs) this.recordTrace(frameId, 'TesseractWorker', 'ocr_worker_init', obs.ocrWorkerInitMs, obs.ocrError ? 'failure' : 'success', obs.ocrError ?? 'OCR çalışanı hazır');
      if (obs.labelLocalizeMs !== undefined) {
        const fb = buildActionableDiagnosticMessage('LABEL_BOUNDARY_FALLBACK');
        this.recordTrace(frameId, 'LabelDetector', 'label_localize', obs.labelLocalizeMs, 'success', obs.layoutDetected ? `Etiket bölgesi kilitlendi (${obs.detectedRegionCount ?? 1})` : fb.messageTr, undefined, obs.layoutDetected ? undefined : fb.recoveryTr);
      }
      this.recordTrace(frameId, 'RoiOcrEngine', 'ocr_recognize', obs.durationMs ?? 0, obs.ocrError ? 'failure' : 'success', obs.ocrError ?? (obs.codeText ? `Kod: ${obs.codeText}` : obs.nameText ? 'Ürün adı okundu' : 'Karede etiket metni yok'));
      const match = this.evaluateObservation(obs, frameId);
      if (match.tier === 'no_match') { this.seqPresence = observeEmptyFrame(this.seqPresence, { absentFramesToRearm: 2 }).state; return match; }
      this.dispatchIfVerified(match, obs, 'label', frameId);
      return match;
    } finally { this.isObservingFrame.set(false); }
  }

  evaluateObservation(obs: VisualLabelObservation, frameId = this.tracker.nextFrameId()): VisualMatchResult {
    this.lastObservation.set(obs);
    if (obs.ocrError) {
      this.lockMachine.set(transitionToLockError(this.lockMachine(), obs.ocrError));
      const errRes: VisualMatchResult = { tier: 'no_match', matchedStage: 'none', selected: null, candidates: [], autoSelectAllowed: false, hasConflict: false, extractedCode: null, extractedName: null, validBarcode: null, explanation: `OCR motor hatası: ${obs.ocrError}` };
      this.lastVisualMatch.set(errRes); return errRes;
    }
    const t0 = Date.now();
    const match = matchVisualStockObservation(obs, this.store.stokKartlari(), this.approvedAliasesMap());
    this.recordTrace(frameId, 'VisualStockMatcher', 'product_match', Date.now() - t0, match.selected ? 'success' : match.hasConflict ? 'warning' : 'skipped', match.explanation);
    this.lastVisualMatch.set(match); return match;
  }

  confirmVisualCandidate(product: StokKarti, learnAlias = true): void {
    const frameId = this.tracker.nextFrameId(); const obs = this.lastObservation();
    const rawKey = obs?.codeText ?? obs?.barcodeValue ?? obs?.nameText ?? product.productCode;
    const t0 = Date.now(); this.platform.processInput('label', product.productCode);
    if (this.platform.session().mode === 'single') {
      const base = this.lockMachine().state === 'LOCKED' ? unlockLockMachine(this.lockMachine()) : this.lockMachine();
      this.lockMachine.set(transitionToLocked(base, product, 'operator_confirmed', this.lastVisualMatch()?.matchedStage ?? 'name', `op-${Date.now()}`).snapshot);
    } else { this.sequentialToast.set(`+1 Onaylandı: ${product.productCode} · ${product.productName}`); }
    this.recordTrace(frameId, 'AisrpVisualOrchestrator', 'session_dispatch', Date.now() - t0, 'success', `Operatör onayıyla eklendi: ${product.productCode}`);
    if (learnAlias && rawKey && canonicalSku(rawKey) !== canonicalSku(product.productCode)) {
      const fb = this.platform.submitFeedback({ eventId: `vis-${Date.now()}`, originalInput: rawKey, recognitionOutput: product.productCode, candidateProductIds: [product.id], selectedProductId: product.id, addedAlias: rawKey, reason: 'Operatör AI görsel adayını doğruladı' });
      this.platform.approveFeedback(fb.id);
    }
  }

  private dispatchIfVerified(match: VisualMatchResult, obs: VisualLabelObservation, channel: 'label' | 'barcode' | 'qr', frameId: number, format?: CameraDetectionEvent['symbology'], decodeDurationMs?: number): void {
    if (!match.autoSelectAllowed || !match.selected) return;
    const mode = this.platform.session().mode; const eventId = `disp-${frameId}-${Date.now()}`;
    if (mode === 'single') {
      if (this.lockMachine().state === 'LOCKED') return;
      this.lockMachine.set(transitionToMatchFound(this.lockMachine(), match.matchedStage ?? 'barcode', eventId));
    } else {
      const pres = observeFrameDetection(this.seqPresence, `${match.selected.id}`, Date.now(), { absentFramesToRearm: 2 });
      this.seqPresence = pres.state; if (!pres.shouldEmit) return;
    }
    const t0 = Date.now();
    if (channel === 'label') this.platform.analyzeLabelText([match.extractedCode ?? match.selected.productCode, match.extractedName ?? obs.nameText].filter(Boolean).join('\n'), 'label');
    else this.platform.processInput(channel, match.selected.productCode, { format, decodeDurationMs });
    if (mode === 'single') {
      this.lockMachine.set(transitionToLocked(this.lockMachine(), match.selected, 'auto', match.matchedStage ?? 'barcode', eventId).snapshot);
      if (!this.isFrozen()) this.toggleFreeze();
    } else { this.sequentialToast.set(`+1 Otomatik Eklendi: ${match.selected.productCode} · ${match.selected.productName}`); }
    this.recordTrace(frameId, 'AisrpVisualOrchestrator', 'session_dispatch', Date.now() - t0, 'success', `${match.selected.productCode} oturuma aktarıldı (${mode})`);
  }

  private recordTrace(frameId: number, component: string, stage: DiagnosticStage, durationMs: number, status: DiagnosticStatus, message: string, errorCode?: string, recoveryAction?: string): void {
    const entry = this.tracker.createEntry({ frameId, component, processingStage: stage, durationMs, status, errorCode, errorMessage: message, recoveryAction });
    this.diagnosticTrace.update(list => appendDiagnosticTrace(list, entry));
    this.stageMetrics.update(m => recordStageMetric(m, stage, durationMs));
  }
}
