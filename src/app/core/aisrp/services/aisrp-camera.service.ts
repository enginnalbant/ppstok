import { Injectable, OnDestroy, signal } from '@angular/core';
import type { BarcodeSymbology, ImageQualityReport, ScanPresenceState } from '../../../models';
import {
  EMPTY_CAMERA_CAPABILITIES, type AdaptiveFrameScheduler, type CameraLease, type CameraTrackCapabilities,
  applyCameraTrackControl, attachStreamInterruptionRecovery, createAdaptiveFrameScheduler,
  globalCameraLeaseManager, probeCameraCapabilities
} from '../capture/camera-controller.utils';
import { FrameConsensusTracker } from '../capture/frame-consensus.utils';
import { HidScannerBuffer, type HidScanPayload } from '../capture/hid-scanner.utils';
import { UnifiedBarcodeDecoderAdapter } from '../recognition/decoder-adapter.utils';
import type { VisualLabelObservation } from '../recognition/visual-stock-matcher.utils';
import {
  SlidingWindowFpsMeter, decodeCanvasWithSelectiveEnhance, drawVideoFrameToCanvas,
  listVideoInputDevices, openPreferredCameraStream, readBarcodeOrLabelFromImageFile, type ImageFileReadResult
} from '../vision/aisrp-camera-io.utils';
import { analyzeImageQuality } from '../vision/image-quality.utils';
import type { ScanRegionPreset } from '../vision/scan-region-preset.utils';
import { disposeOcrWorker, observeLabelFrameWithRoiOcr, warmSmartOcrWorker, type RoiOcrOptions } from '../vision/visual-roi-ocr.utils';
import { createPresenceState, normalizePresenceSignature, observeEmptyFrame, observeFrameDetection, resetPresenceState } from '../sessions/presence-fsm.utils';

export interface CameraDetectionEvent { rawValue: string; symbology: BarcodeSymbology; decodeDurationMs: number; backend: string; enhanced: boolean; }
export interface CameraZoomRange { min: number; max: number; step: number; }
export type CameraFocusStatus = 'continuous' | 'single-shot' | 'manual' | 'unsupported';
export type CameraResolutionPreset = '1080p' | '720p';
export type { ImageFileReadResult };

const REAR_CAM_RE = /back|rear|environment|arka/i;

@Injectable({ providedIn: 'root' })
export class AisrpCameraService implements OnDestroy {
  readonly isActive = signal(false); readonly isInitializing = signal(false); readonly isProcessingOcr = signal(false);
  readonly devices = signal<MediaDeviceInfo[]>([]); readonly selectedDeviceId = signal<string | null>(null);
  readonly capabilities = signal<CameraTrackCapabilities>({ ...EMPTY_CAMERA_CAPABILITIES });
  readonly torchSupported = signal(false); readonly torchEnabled = signal(false);
  readonly zoomRange = signal<CameraZoomRange>({ min: 1, max: 1, step: 0.1 }); readonly zoomLevel = signal(1);
  readonly autofocusEnabled = signal(true); readonly focusStatus = signal<CameraFocusStatus>('unsupported');
  readonly manualFocusDistance = signal(0); readonly exposureCompensation = signal(0);
  readonly resolutionPreset = signal<CameraResolutionPreset>('1080p');
  readonly actualResolution = signal<{ width: number; height: number }>({ width: 0, height: 0 });
  readonly errorMessage = signal<string | null>(null); readonly activeOwnerId = signal<string | null>(null);
  readonly lastQualityReport = signal<ImageQualityReport | null>(null); readonly scanRegionPreset = signal<ScanRegionPreset>('single_10x3');
  readonly activeFps = signal(0); readonly recognitionFps = signal(0); readonly targetFps = signal<30 | 60>(60);
  readonly lastInitDurationMs = signal(0); readonly lastVideoPlayDurationMs = signal(0); readonly isRecognitionPaused = signal(false);

  private lease: CameraLease | null = null; private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null; private onEventCb: ((ev: CameraDetectionEvent) => void) | null = null;
  private scheduler: AdaptiveFrameScheduler | null = null; private detachRecovery: (() => void) | null = null;
  private readonly decoder = new UnifiedBarcodeDecoderAdapter({ preferNative: true });
  private readonly consensus = new FrameConsensusTracker({ windowMs: 900, requiredHits: 2 });
  private readonly videoFpsMeter = new SlidingWindowFpsMeter(); private readonly decodeFpsMeter = new SlidingWindowFpsMeter();
  private presence: ScanPresenceState = createPresenceState(); private canvas: HTMLCanvasElement | null = null;
  private readonly hidBuffer = new HidScannerBuffer(); private hidListener: ((ev: KeyboardEvent) => void) | null = null;
  private userPickedDevice = false; private emptyDecodeCount = 0;

  async start(ownerId: string, videoEl: HTMLVideoElement, onEvent: (event: CameraDetectionEvent) => void, deviceId?: string, autoRearDone = false): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) { this.errorMessage.set('Bu tarayıcıda kamera erişimi desteklenmiyor.'); return false; }
    this.stopInternal();
    const acquired = globalCameraLeaseManager.acquire(ownerId, { deviceId, preempt: true, onRevoke: () => this.stopInternal() });
    if (!acquired.granted || !acquired.lease) { this.errorMessage.set(acquired.reason ?? 'Kamera başka bir bileşen tarafından kullanılıyor.'); return false; }
    const startedAt = performance.now();
    this.lease = acquired.lease; this.activeOwnerId.set(ownerId); this.videoEl = videoEl; this.onEventCb = onEvent;
    this.isInitializing.set(true); this.errorMessage.set(null); warmSmartOcrWorker();
    try {
      await this.decoder.init();
      const targetDev = deviceId ?? (this.userPickedDevice ? this.selectedDeviceId() ?? undefined : undefined);
      const { stream } = await openPreferredCameraStream(targetDev, this.targetFps(), this.resolutionPreset() === '1080p');
      if (!this.lease || !globalCameraLeaseManager.isOwner(this.lease.leaseId)) { stream.getTracks().forEach(t => t.stop()); return false; }
      this.stream = stream; videoEl.srcObject = stream; videoEl.setAttribute('playsinline', 'true');
      const playAt = performance.now(); await videoEl.play();
      this.lastVideoPlayDurationMs.set(Math.round(performance.now() - playAt));
      const track = stream.getVideoTracks()[0];
      const caps = probeCameraCapabilities(track);
      this.capabilities.set(caps); this.torchSupported.set(caps.torch); this.torchEnabled.set(false);
      this.zoomRange.set({ min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step }); this.zoomLevel.set(caps.zoom.current);
      this.manualFocusDistance.set(caps.manualFocus.current); this.exposureCompensation.set(caps.exposureCompensation.current);
      this.autofocusEnabled.set(caps.autofocus); this.focusStatus.set(caps.autofocus ? 'continuous' : 'unsupported');
      if (caps.autofocus) void applyCameraTrackControl(track, { focusMode: 'continuous' });
      const s = track?.getSettings?.();
      if (s?.deviceId) this.selectedDeviceId.set(s.deviceId);
      this.actualResolution.set({ width: s?.width ?? videoEl.videoWidth, height: s?.height ?? videoEl.videoHeight });
      this.activeFps.set(Math.round(s?.frameRate ?? Math.min(this.targetFps(), caps.maxFrameRate || 30)));
      await this.refreshVideoDevices();
      if (!deviceId && !this.userPickedDevice && !autoRearDone) {
        const rear = this.devices().find(d => d.deviceId && REAR_CAM_RE.test(d.label || ''));
        if (rear && rear.deviceId !== s?.deviceId) { this.isInitializing.set(false); return this.start(ownerId, videoEl, onEvent, rear.deviceId, true); }
      }
      this.detachRecovery = attachStreamInterruptionRecovery(stream, () => { this.errorMessage.set('Kamera akışı kesildi.'); this.stopInternal(); });
      this.presence = resetPresenceState(); this.consensus.reset(); this.videoFpsMeter.reset(); this.decodeFpsMeter.reset();
      this.scheduler = createAdaptiveFrameScheduler(videoEl as unknown as Parameters<typeof createAdaptiveFrameScheduler>[0], {
        minIntervalMs: 25, maxIntervalMs: 90, initialIntervalMs: 33,
        onVideoFrame: () => { const live = this.videoFpsMeter.record(); if (live >= 15) this.activeFps.set(live); },
        onFrame: () => this.processVideoFrame(),
      });
      this.scheduler.start();
      this.isActive.set(true); this.lastInitDurationMs.set(Math.round(performance.now() - startedAt));
      return true;
    } catch (err) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Kamera başlatılamadı.');
      this.stopInternal(); return false;
    } finally { this.isInitializing.set(false); }
  }

  stop(ownerId?: string): void { if (!ownerId || !this.activeOwnerId() || this.activeOwnerId() === ownerId) this.stopInternal(); }

  async setTargetFps(fps: 30 | 60): Promise<void> { this.targetFps.set(fps); await this.restartIfActive(); }
  async setResolutionPreset(res: CameraResolutionPreset): Promise<void> { this.resolutionPreset.set(res); await this.restartIfActive(); }

  async setAutofocus(enabled: boolean): Promise<boolean> {
    const t = this.stream?.getVideoTracks()[0]; const c = this.capabilities(); if (!t || !c.autofocus) return false;
    const mode = enabled ? 'continuous' : (c.manualFocus.supported ? 'manual' : 'continuous');
    const ok = await applyCameraTrackControl(t, { focusMode: mode });
    if (ok) { this.autofocusEnabled.set(mode === 'continuous'); this.focusStatus.set(mode); } return ok;
  }

  async setManualFocusDistance(val: number): Promise<boolean> {
    const t = this.stream?.getVideoTracks()[0]; const r = this.capabilities().manualFocus; if (!t || !r.supported) return false;
    const clamped = Math.min(r.max, Math.max(r.min, val));
    const ok = await applyCameraTrackControl(t, { focusMode: 'manual', focusDistance: clamped });
    if (ok) { this.autofocusEnabled.set(false); this.focusStatus.set('manual'); this.manualFocusDistance.set(clamped); } return ok;
  }

  async setExposureCompensation(val: number): Promise<boolean> {
    const t = this.stream?.getVideoTracks()[0]; const r = this.capabilities().exposureCompensation; if (!t || !r.supported) return false;
    const clamped = Math.min(r.max, Math.max(r.min, val));
    const ok = await applyCameraTrackControl(t, { exposureCompensation: clamped });
    if (ok) this.exposureCompensation.set(clamped); return ok;
  }

  async focusAtPoint(normX: number, normY: number): Promise<boolean> {
    const t = this.stream?.getVideoTracks()[0]; if (!t || !this.capabilities().autofocus) return false;
    this.focusStatus.set('single-shot');
    const ok = await applyCameraTrackControl(t, { focusMode: 'single-shot', pointsOfInterest: [{ x: Math.max(0.05, Math.min(0.95, normX)), y: Math.max(0.05, Math.min(0.95, normY)) }] });
    if (!ok) { this.focusStatus.set('continuous'); return applyCameraTrackControl(t, { focusMode: 'continuous' }); }
    setTimeout(() => { if (this.autofocusEnabled()) { this.focusStatus.set('continuous'); void applyCameraTrackControl(t, { focusMode: 'continuous' }); } }, 900);
    return true;
  }

  async toggleTorch(): Promise<boolean> {
    const t = this.stream?.getVideoTracks()[0]; if (!t || !this.torchSupported()) return false;
    const next = !this.torchEnabled(); const ok = await applyCameraTrackControl(t, { torch: next });
    if (ok) this.torchEnabled.set(next); return ok;
  }

  async setZoom(val: number): Promise<boolean> {
    const t = this.stream?.getVideoTracks()[0]; const r = this.zoomRange(); if (!t || r.max <= r.min) return false;
    const clamped = Math.min(r.max, Math.max(r.min, val)); const ok = await applyCameraTrackControl(t, { zoom: clamped });
    if (ok) this.zoomLevel.set(clamped); return ok;
  }

  async switchCamera(deviceId: string): Promise<boolean> {
    if (!deviceId) return false;
    this.userPickedDevice = true; this.selectedDeviceId.set(deviceId); const owner = this.activeOwnerId();
    return this.isActive() && owner && this.videoEl && this.onEventCb ? this.start(owner, this.videoEl, this.onEventCb, deviceId, true) : true;
  }

  async captureLabelObservation(options?: string | RoiOcrOptions): Promise<VisualLabelObservation | null> {
    const frame = drawVideoFrameToCanvas(this.videoEl, this.scanRegionPreset(), 960, (w, h) => this.ensureCanvas(w, h), true);
    if (!frame) return null;
    this.isProcessingOcr.set(true);
    try {
      const img = frame.readImageData();
      this.lastQualityReport.set(analyzeImageQuality(img));
      const opts: RoiOcrOptions = typeof options === 'string' ? { barcodeValue: options, roiPreCropped: true } : { roiPreCropped: true, ...(options ?? {}) };
      return await observeLabelFrameWithRoiOcr(frame.canvas, img, opts);
    } catch (err) { return { ocrError: err instanceof Error ? err.message : 'OCR hatası oluştu.', timestampMs: Date.now() }; }
    finally { this.isProcessingOcr.set(false); }
  }

  setFrameFrozen(frozen: boolean): void { if (frozen) this.pauseRecognition(true); else this.resumeRecognition(); }
  setScanningPaused(paused: boolean): void { if (paused) this.pauseRecognition(true); else this.resumeRecognition(); }
  pauseRecognition(freezeVideo = true): void { if (this.isRecognitionPaused() && !this.scheduler?.isRunning()) return; this.isRecognitionPaused.set(true); this.scheduler?.stop(); this.recognitionFps.set(0); if (freezeVideo) this.videoEl?.pause(); }
  resumeRecognition(): void { this.isRecognitionPaused.set(false); this.emptyDecodeCount = 0; this.presence = resetPresenceState(); this.consensus.reset(); if (this.videoEl) void this.videoEl.play().catch(() => undefined); if (this.isActive()) this.scheduler?.start(); }
  stopRecognition(): void { this.isRecognitionPaused.set(true); this.scheduler?.stop(); this.scheduler = null; this.recognitionFps.set(0); }
  async captureCurrentFrameForOcr(): Promise<string> { return (await this.captureLabelObservation())?.rawFrameText ?? ''; }
  readImageFile(file: File): Promise<ImageFileReadResult> { return readBarcodeOrLabelFromImageFile(file, this.decoder, (w, h) => this.ensureCanvas(w, h)); }

  attachHidListener(onHidPayload: (payload: HidScanPayload) => void): void {
    this.detachHidListener(); if (typeof window === 'undefined') return;
    this.hidBuffer.reset();
    this.hidListener = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) && !target.dataset?.['aisrpHid']) return;
      const p = this.hidBuffer.feed({ key: ev.key, timestamp: ev.timeStamp || Date.now(), ctrlKey: ev.ctrlKey, altKey: ev.altKey, metaKey: ev.metaKey });
      if (p) { ev.preventDefault(); onHidPayload(p); }
    };
    window.addEventListener('keydown', this.hidListener, true);
  }
  detachHidListener(): void { if (this.hidListener && typeof window !== 'undefined') window.removeEventListener('keydown', this.hidListener, true); this.hidListener = null; this.hidBuffer.reset(); }
  ngOnDestroy(): void { this.stopInternal(); this.detachHidListener(); this.decoder.dispose(); void disposeOcrWorker(); }

  private async restartIfActive(): Promise<void> { const o = this.activeOwnerId(); if (this.isActive() && o && this.videoEl && this.onEventCb) await this.start(o, this.videoEl, this.onEventCb, this.selectedDeviceId() ?? undefined, true); }

  private async processVideoFrame(): Promise<void> {
    if (this.isRecognitionPaused()) return;
    const frame = drawVideoFrameToCanvas(this.videoEl, this.scanRegionPreset(), 640, (w, h) => this.ensureCanvas(w, h), false);
    if (!frame) return;
    this.recognitionFps.set(this.decodeFpsMeter.record());
    const allowEnhance = (this.emptyDecodeCount % 4) === 3;
    const { decoded, enhanced } = await decodeCanvasWithSelectiveEnhance(this.decoder, frame.canvas, frame.ctx, frame.readImageData, q => this.lastQualityReport.set(q), allowEnhance);
    if (!decoded) { this.emptyDecodeCount++; this.presence = observeEmptyFrame(this.presence).state; return; }
    this.emptyDecodeCount = 0;
    const vote = this.consensus.observe({ rawValue: decoded.rawValue, symbology: decoded.symbology, checkDigitValid: decoded.validation.checkDigitValid, timestampMs: Date.now() });
    if (!vote.accepted) return;
    const d = observeFrameDetection(this.presence, normalizePresenceSignature(decoded.rawValue, decoded.symbology)); this.presence = d.state;
    if (d.shouldEmit) this.onEventCb?.({ rawValue: decoded.rawValue, symbology: decoded.symbology, decodeDurationMs: decoded.durationMs, backend: decoded.backend, enhanced });
  }

  private ensureCanvas(w: number, h: number): HTMLCanvasElement { if (!this.canvas) this.canvas = document.createElement('canvas'); if (this.canvas.width !== w) this.canvas.width = w; if (this.canvas.height !== h) this.canvas.height = h; return this.canvas; }
  private async refreshVideoDevices(): Promise<void> { this.devices.set(await listVideoInputDevices()); }
  private stopInternal(): void {
    this.scheduler?.stop(); this.scheduler = null; this.detachRecovery?.(); this.detachRecovery = null;
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
    if (this.videoEl) this.videoEl.srcObject = null;
    if (this.lease) { globalCameraLeaseManager.release(this.lease.leaseId); this.lease = null; }
    this.isActive.set(false); this.isInitializing.set(false); this.isRecognitionPaused.set(false); this.torchEnabled.set(false); this.activeOwnerId.set(null);
    this.activeFps.set(0); this.recognitionFps.set(0); this.capabilities.set({ ...EMPTY_CAMERA_CAPABILITIES }); this.focusStatus.set('unsupported');
    this.presence = resetPresenceState(); this.consensus.reset(); this.emptyDecodeCount = 0;
  }
}
