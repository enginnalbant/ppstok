import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../state/app-store.service';
import { AisrpCameraService, type CameraDetectionEvent } from './aisrp-camera.service';
import { AisrpPlatformService } from './aisrp-platform.service';
import { canonicalSku } from '../recognition/visual-signal-parser.utils';
import {
  matchVisualStockObservation,
  type VisualLabelObservation,
  type VisualMatchResult,
} from '../recognition/visual-stock-matcher.utils';
import { BARCOPRO_LABEL_TEMPLATE } from '../vision/barcopro-label-layout.utils';
import type { OcrPreprocessFilter } from '../vision/ocr-preprocessor.utils';
import { classifyCameraScene, type SceneUnderstanding } from '../vision/scene-classifier.utils';
import {
  buildAiComparisonReport,
  buildLivePipelineStages,
  type AiComparisonReport,
  type PipelineStageStatus,
} from '../intelligence/ai-evidence-comparator.utils';
import type { StokKarti } from '../../../models';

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
  readonly singleLockedProduct = signal<StokKarti | null>(null); readonly sequentialToast = signal<string | null>(null);
  readonly activeTemplate = BARCOPRO_LABEL_TEMPLATE;

  private observerTimer: ReturnType<typeof setInterval> | null = null;
  private lastAutoKey = ''; private lastAutoAt = 0;

  readonly approvedAliasesMap = computed<Map<string, string>>(() => {
    const map = new Map<string, string>();
    for (const fb of this.platform.feedbackList()) {
      if (fb.verificationStatus === 'verified' && fb.selectedProductId) {
        const prod = this.store.stokKartlari().find(p => p.id === fb.selectedProductId);
        const key = (fb.addedAlias ?? fb.originalInput)?.trim();
        if (prod && key) map.set(canonicalSku(key), canonicalSku(prod.productCode));
      }
    }
    return map;
  });

  readonly sceneUnderstanding = computed<SceneUnderstanding>(() => {
    const obs = this.lastObservation();
    return classifyCameraScene({
      quality: this.camera.lastQualityReport(),
      layoutDetected: obs?.layoutDetected,
      codeText: obs?.codeText,
      nameText: obs?.nameText,
      barcodeValue: obs?.barcodeValue,
      rawFrameText: obs?.rawFrameText,
    });
  });

  readonly comparisonReport = computed<AiComparisonReport | null>(() => {
    const obs = this.lastObservation();
    const match = this.lastVisualMatch();
    return obs && match ? buildAiComparisonReport(obs, match) : null;
  });

  readonly pipelineStages = computed<PipelineStageStatus[]>(() =>
    buildLivePipelineStages({
      cameraActive: this.camera.isActive(),
      isBlurry: Boolean(this.camera.lastQualityReport()?.isBlurry),
      isObserving: this.isObservingFrame(),
      obs: this.lastObservation(),
      match: this.lastVisualMatch(),
      sessionMode: this.platform.session().mode,
    })
  );

  setScanMode(mode: CameraScanMode): void {
    this.scanMode.set(mode);
    this.aiObserverEnabled.set(mode !== 'barcode_fast');
    if (mode === 'deep_ai_inspect') this.ocrFilter.set('auto_otsu');
  }

  toggleFreeze(): void {
    const next = !this.isFrozen();
    this.isFrozen.set(next);
    this.camera.setFrameFrozen(next);
  }

  unlockSingleScan(): void {
    this.singleLockedProduct.set(null);
    this.lastVisualMatch.set(null);
    this.lastAutoKey = '';
    if (this.isFrozen()) this.toggleFreeze();
  }

  cycleRotation(): void {
    const order: readonly (0 | 90 | 180 | 270)[] = [0, 90, 180, 270];
    this.rotationDeg.set(order[(order.indexOf(this.rotationDeg()) + 1) % order.length]);
  }

  setSessionModeWithRoi(mode: 'single' | 'sequential'): void {
    this.platform.setMode(mode);
    this.camera.scanRegionPreset.set(mode === 'single' ? 'single_10x3' : 'multi_10x6');
    if (mode === 'sequential' && this.singleLockedProduct()) this.unlockSingleScan();
  }

  startLiveObserver(): void {
    this.stopLiveObserver();
    if (typeof setInterval === 'undefined') return;
    this.camera.scanRegionPreset.set(this.platform.session().mode === 'single' ? 'single_10x3' : 'multi_10x6');
    this.observerTimer = setInterval(() => {
      if (!this.aiObserverEnabled() || this.scanMode() === 'barcode_fast' || !this.camera.isActive() || this.isObservingFrame() || this.isFrozen() || this.singleLockedProduct()) return;
      if (this.camera.lastQualityReport()?.isBlurry) return;
      void this.observeLiveFrame(undefined, false);
    }, 950);
  }

  stopLiveObserver(): void {
    if (this.observerTimer) { clearInterval(this.observerTimer); this.observerTimer = null; }
    this.singleLockedProduct.set(null);
    if (this.isFrozen()) { this.isFrozen.set(false); this.camera.setFrameFrozen(false); }
  }

  handleCameraBarcode(ev: CameraDetectionEvent): void {
    if (this.singleLockedProduct()) return;
    // Priority 1: Barcode alone is sufficient -> match immediately & skip OCR!
    const obs: VisualLabelObservation = { barcodeValue: ev.rawValue, layoutDetected: true, passUsed: 'barcode_only', timestampMs: Date.now() };
    const match = this.evaluateObservation(obs);
    if (match.autoSelectAllowed && match.selected) {
      this.dispatchIfVerified(match, obs, ev.symbology === 'QR_CODE' ? 'qr' : 'barcode', ev.symbology, ev.decodeDurationMs);
    } else if (match.tier === 'no_match' && this.scanMode() !== 'barcode_fast') {
      // Priority 2 & 3 fallback: Stock Code -> Product Name via OCR
      void this.observeLiveFrame(ev.rawValue, false);
    }
  }

  async observeLiveFrame(barcodeHint?: string, manual = true): Promise<VisualMatchResult | null> {
    if (!this.camera.isActive()) return null;
    if (manual && this.singleLockedProduct()) this.unlockSingleScan();
    if (this.isObservingFrame()) {
      if (!manual) return null;
      await new Promise(r => setTimeout(r, 300));
      if (this.isObservingFrame()) return this.lastVisualMatch();
    }
    this.isObservingFrame.set(true);
    try {
      const obs = await this.camera.captureLabelObservation({
        barcodeValue: barcodeHint, filter: this.ocrFilter(), rotationDeg: this.rotationDeg(),
        deepMode: manual || this.scanMode() === 'deep_ai_inspect',
        stopAfterCode: true, roiPreCropped: true,
      });
      if (!obs) return null;
      const match = this.evaluateObservation(obs);
      this.dispatchIfVerified(match, obs, 'label');
      return match;
    } finally { this.isObservingFrame.set(false); }
  }

  evaluateObservation(obs: VisualLabelObservation): VisualMatchResult {
    this.lastObservation.set(obs);
    if (obs.ocrError) {
      const errRes: VisualMatchResult = {
        tier: 'no_match', matchedStage: 'none', selected: null, candidates: [], autoSelectAllowed: false, hasConflict: false,
        extractedCode: null, extractedName: null, validBarcode: null, explanation: `OCR motor hatası: ${obs.ocrError}`,
      };
      this.lastVisualMatch.set(errRes);
      return errRes;
    }
    const match = matchVisualStockObservation(obs, this.store.stokKartlari(), this.approvedAliasesMap());
    this.lastVisualMatch.set(match);
    return match;
  }

  confirmVisualCandidate(product: StokKarti, learnAlias = true): void {
    const obs = this.lastObservation();
    const rawKey = obs?.codeText ?? obs?.barcodeValue ?? obs?.nameText ?? product.productCode;
    this.platform.processInput('label', product.productCode);
    if (this.platform.session().mode === 'single') this.singleLockedProduct.set(product);
    else this.sequentialToast.set(`+1 Eklendi: ${product.productCode} · ${product.productName}`);
    if (learnAlias && rawKey && canonicalSku(rawKey) !== canonicalSku(product.productCode)) {
      const fb = this.platform.submitFeedback({
        eventId: `vis-${Date.now()}`, originalInput: rawKey, recognitionOutput: product.productCode,
        candidateProductIds: [product.id], selectedProductId: product.id, addedAlias: rawKey,
        reason: 'Operatör AI görsel adayını doğruladı',
      });
      this.platform.approveFeedback(fb.id);
    }
  }

  private dispatchIfVerified(
    match: VisualMatchResult, obs: VisualLabelObservation, channel: 'label' | 'barcode' | 'qr',
    format?: CameraDetectionEvent['symbology'], decodeDurationMs?: number
  ): void {
    if (!match.autoSelectAllowed || !match.selected) return;
    const key = match.selected.id;
    const now = Date.now();
    const cooldown = this.platform.session().mode === 'sequential' ? 1800 : 3000;
    if (key === this.lastAutoKey && now - this.lastAutoAt < cooldown) return;
    this.lastAutoKey = key;
    this.lastAutoAt = now;

    if (channel === 'label') {
      const text = [match.extractedCode ?? match.selected.productCode, match.extractedName ?? obs.nameText].filter(Boolean).join('\n');
      this.platform.analyzeLabelText(text, 'label');
    } else {
      this.platform.processInput(channel, match.selected.productCode, { format, decodeDurationMs });
    }

    if (this.platform.session().mode === 'single') {
      this.singleLockedProduct.set(match.selected);
      if (!this.isFrozen()) this.toggleFreeze();
    } else {
      this.sequentialToast.set(`+1 Otomatik Eklendi: ${match.selected.productCode} · ${match.selected.productName}`);
    }
  }
}
