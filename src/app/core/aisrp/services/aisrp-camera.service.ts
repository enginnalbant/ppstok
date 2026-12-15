import { Injectable, OnDestroy, signal } from '@angular/core';
import type { BarcodeSymbology, ImageQualityReport, ScanPresenceState } from '../../../models';
import {
  type AdaptiveFrameScheduler, type CameraLease, applyCameraTrackControl, attachStreamInterruptionRecovery,
  createAdaptiveFrameScheduler, globalCameraLeaseManager, probeCameraCapabilities
} from '../capture/camera-controller.utils';
import { FrameConsensusTracker } from '../capture/frame-consensus.utils';
import { HidScannerBuffer, type HidScanPayload } from '../capture/hid-scanner.utils';
import { UnifiedBarcodeDecoderAdapter } from '../recognition/decoder-adapter.utils';
import type { VisualLabelObservation } from '../recognition/visual-stock-matcher.utils';
import {
  decodeCanvasWithSelectiveEnhance, drawVideoFrameToCanvas, listVideoInputDevices, openPreferredCameraStream, readBarcodeOrLabelFromImageFile, type ImageFileReadResult
} from '../vision/aisrp-camera-io.utils';
import { analyzeImageQuality } from '../vision/image-quality.utils';
import type { ScanRegionPreset } from '../vision/scan-region-preset.utils';
import { disposeOcrWorker, observeLabelFrameWithRoiOcr, warmSmartOcrWorker, type RoiOcrOptions } from '../vision/visual-roi-ocr.utils';
import { createPresenceState, normalizePresenceSignature, observeEmptyFrame, observeFrameDetection, resetPresenceState } from '../sessions/presence-fsm.utils';

export interface CameraDetectionEvent { rawValue: string; symbology: BarcodeSymbology; decodeDurationMs: number; backend: string; enhanced: boolean; }
export interface CameraZoomRange { min: number; max: number; step: number; }
export type { ImageFileReadResult };

const REAR_CAM_RE = /back|rear|environment|arka/i;

@Injectable({ providedIn: 'root' })
export class AisrpCameraService implements OnDestroy {
  readonly isActive = signal(false); readonly isInitializing = signal(false); readonly isProcessingOcr = signal(false);
  readonly devices = signal<MediaDeviceInfo[]>([]); readonly selectedDeviceId = signal<string | null>(null);
  readonly torchSupported = signal(false); readonly torchEnabled = signal(false);
  readonly zoomRange = signal<CameraZoomRange>({ min: 1, max: 1, step: 0.1 }); readonly zoomLevel = signal(1);
  readonly errorMessage = signal<string | null>(null); readonly activeOwnerId = signal<string | null>(null);
  readonly lastQualityReport = signal<ImageQualityReport | null>(null);
  readonly activeFps = signal(0); readonly targetFps = signal<30 | 60>(60);
  readonly scanRegionPreset = signal<ScanRegionPreset>('single_10x3');
  readonly lastInitDurationMs = signal(0);

  private lease: CameraLease | null = null; private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null; private onEventCb: ((ev: CameraDetectionEvent) => void) | null = null;
  private scheduler: AdaptiveFrameScheduler | null = null; private detachRecovery: (() => void) | null = null;
  private readonly decoder = new UnifiedBarcodeDecoderAdapter({ preferNative: true });
  private readonly consensus = new FrameConsensusTracker({ windowMs: 900, requiredHits: 2 });
  private presence: ScanPresenceState = createPresenceState(); private canvas: HTMLCanvasElement | null = null;
  private readonly hidBuffer = new HidScannerBuffer(); private hidListener: ((ev: KeyboardEvent) => void) | null = null;
  private userPickedDevice = false;

  async start(ownerId: string, videoEl: HTMLVideoElement, onEvent: (event: CameraDetectionEvent) => void, deviceId?: string, autoRearDone = false): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) { this.errorMessage.set('Bu tarayıcıda kamera erişimi desteklenmiyor.'); return false; }
    this.stopInternal();
    const acquired = globalCameraLeaseManager.acquire(ownerId, { deviceId, preempt: true, onRevoke: () => this.stopInternal() });
    if (!acquired.granted || !acquired.lease) { this.errorMessage.set(acquired.reason ?? 'Kamera başka bir bileşen tarafından kullanılıyor.'); return false; }
    const startedAt = performance.now();
    this.lease = acquired.lease; this.activeOwnerId.set(ownerId); this.videoEl = videoEl; this.onEventCb = onEvent;
    this.isInitializing.set(true); this.errorMessage.set(null);
    warmSmartOcrWorker();
    try {
      await this.decoder.init();
      const targetDev = deviceId ?? (this.userPickedDevice ? this.selectedDeviceId() ?? undefined : undefined);
      const stream = await openPreferredCameraStream(targetDev, this.targetFps());
      if (!this.lease || !globalCameraLeaseManager.isOwner(this.lease.leaseId)) { stream.getTracks().forEach(t => t.stop()); return false; }
      this.stream = stream; videoEl.srcObject = stream; videoEl.setAttribute('playsinline', 'true'); await videoEl.play();
      const track = stream.getVideoTracks()[0];
      const caps = probeCameraCapabilities(track);
      this.torchSupported.set(caps.torch); this.torchEnabled.set(false);
      this.zoomRange.set({ min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step }); this.zoomLevel.set(caps.zoom.current);
      if (caps.autofocus) void applyCameraTrackControl(track, { focusMode: 'continuous' });
      const settings = track?.getSettings?.();
      const activeDevId = settings?.deviceId;
      if (activeDevId) this.selectedDeviceId.set(activeDevId);
      const streamFps = Math.round(settings?.frameRate ?? this.targetFps());
      this.activeFps.set(streamFps >= 45 ? 60 : Math.max(30, streamFps));
      await this.refreshVideoDevices();

      if (!deviceId && !this.userPickedDevice && !autoRearDone) {
        const rear = this.devices().find(d => d.deviceId && REAR_CAM_RE.test(d.label || ''));
        if (rear && rear.deviceId !== activeDevId) {
          this.isInitializing.set(false);
          return this.start(ownerId, videoEl, onEvent, rear.deviceId, true);
        }
      }
      this.detachRecovery = attachStreamInterruptionRecovery(stream, () => { this.errorMessage.set('Kamera akışı kesildi.'); this.stopInternal(); });
      this.presence = resetPresenceState(); this.consensus.reset();
      this.scheduler = createAdaptiveFrameScheduler(videoEl as unknown as Parameters<typeof createAdaptiveFrameScheduler>[0], { minIntervalMs: 33, maxIntervalMs: 120, initialIntervalMs: 50, onFrame: () => this.processVideoFrame() });
      this.scheduler.start();
      this.isActive.set(true); this.lastInitDurationMs.set(Math.round(performance.now() - startedAt));
      return true;
    } catch (err) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Kamera başlatılamadı.');
      this.stopInternal(); return false;
    } finally { this.isInitializing.set(false); }
  }

  stop(ownerId?: string): void { if (!ownerId || !this.activeOwnerId() || this.activeOwnerId() === ownerId) this.stopInternal(); }

  async setTargetFps(fps: 30 | 60): Promise<void> {
    this.targetFps.set(fps);
    const owner = this.activeOwnerId();
    if (this.isActive() && owner && this.videoEl && this.onEventCb) {
      await this.start(owner, this.videoEl, this.onEventCb, this.selectedDeviceId() ?? undefined, true);
    }
  }

  async focusAtPoint(normX: number, normY: number): Promise<boolean> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return false;
    const x = Math.max(0.05, Math.min(0.95, normX)); const y = Math.max(0.05, Math.min(0.95, normY));
    const ok = await applyCameraTrackControl(track, { focusMode: 'single-shot', pointsOfInterest: [{ x, y }] });
    if (!ok) return applyCameraTrackControl(track, { focusMode: 'continuous' });
    setTimeout(() => void applyCameraTrackControl(track, { focusMode: 'continuous' }), 900);
    return true;
  }

  async toggleTorch(): Promise<boolean> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track || !this.torchSupported()) return false;
    const next = !this.torchEnabled();
    const ok = await applyCameraTrackControl(track, { torch: next });
    if (ok) this.torchEnabled.set(next);
    return ok;
  }

  async setZoom(val: number): Promise<boolean> {
    const track = this.stream?.getVideoTracks()[0]; const r = this.zoomRange();
    if (!track || r.max <= r.min) return false;
    const clamped = Math.min(r.max, Math.max(r.min, val));
    const ok = await applyCameraTrackControl(track, { zoom: clamped });
    if (ok) this.zoomLevel.set(clamped);
    return ok;
  }

  async switchCamera(deviceId: string): Promise<boolean> {
    if (!deviceId) return false;
    this.userPickedDevice = true; this.selectedDeviceId.set(deviceId);
    const owner = this.activeOwnerId();
    return this.isActive() && owner && this.videoEl && this.onEventCb ? this.start(owner, this.videoEl, this.onEventCb, deviceId, true) : true;
  }

  async captureLabelObservation(options?: string | RoiOcrOptions): Promise<VisualLabelObservation | null> {
    const frame = this.drawVideoFrame(1280);
    if (!frame) return null;
    this.isProcessingOcr.set(true);
    try {
      this.lastQualityReport.set(analyzeImageQuality(frame.imageData));
      const opts: RoiOcrOptions = typeof options === 'string' ? { barcodeValue: options, roiPreCropped: true } : { roiPreCropped: true, ...(options ?? {}) };
      return await observeLabelFrameWithRoiOcr(frame.canvas, frame.imageData, opts);
    } catch (err) {
      return { ocrError: err instanceof Error ? err.message : 'OCR hatası oluştu.', timestampMs: Date.now() };
    } finally { this.isProcessingOcr.set(false); }
  }

  setFrameFrozen(frozen: boolean): void {
    if (!this.videoEl) return;
    if (frozen) this.videoEl.pause(); else void this.videoEl.play().catch(() => undefined);
  }

  async captureCurrentFrameForOcr(): Promise<string> { return (await this.captureLabelObservation())?.rawFrameText ?? ''; }

  readImageFile(file: File): Promise<ImageFileReadResult> {
    return readBarcodeOrLabelFromImageFile(file, this.decoder, (w, h) => this.ensureCanvas(w, h));
  }

  attachHidListener(onHidPayload: (payload: HidScanPayload) => void): void {
    this.detachHidListener();
    if (typeof window === 'undefined') return;
    this.hidBuffer.reset();
    this.hidListener = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) && !target.dataset?.['aisrpHid']) return;
      const payload = this.hidBuffer.feed({ key: ev.key, timestamp: ev.timeStamp || Date.now(), ctrlKey: ev.ctrlKey, altKey: ev.altKey, metaKey: ev.metaKey });
      if (payload) { ev.preventDefault(); onHidPayload(payload); }
    };
    window.addEventListener('keydown', this.hidListener, true);
  }

  detachHidListener(): void {
    if (this.hidListener && typeof window !== 'undefined') window.removeEventListener('keydown', this.hidListener, true);
    this.hidListener = null; this.hidBuffer.reset();
  }

  ngOnDestroy(): void { this.stopInternal(); this.detachHidListener(); this.decoder.dispose(); void disposeOcrWorker(); }

  private async processVideoFrame(): Promise<void> {
    const frame = this.drawVideoFrame(960);
    if (!frame) return;
    const trackFps = this.stream?.getVideoTracks()[0]?.getSettings?.().frameRate;
    if (trackFps && trackFps >= 24) this.activeFps.set(Math.round(trackFps));
    const { decoded, enhanced } = await decodeCanvasWithSelectiveEnhance(this.decoder, frame.canvas, frame.ctx, frame.imageData, q => this.lastQualityReport.set(q));
    if (!decoded) { this.presence = observeEmptyFrame(this.presence).state; return; }
    const vote = this.consensus.observe({ rawValue: decoded.rawValue, symbology: decoded.symbology, checkDigitValid: decoded.validation.checkDigitValid, timestampMs: Date.now() });
    if (!vote.accepted) return;
    const decision = observeFrameDetection(this.presence, normalizePresenceSignature(decoded.rawValue, decoded.symbology));
    this.presence = decision.state;
    if (decision.shouldEmit) this.onEventCb?.({ rawValue: decoded.rawValue, symbology: decoded.symbology, decodeDurationMs: decoded.durationMs, backend: decoded.backend, enhanced });
  }

  private drawVideoFrame(maxDim: number) {
    return drawVideoFrameToCanvas(this.videoEl, this.scanRegionPreset(), maxDim, (w, h) => this.ensureCanvas(w, h));
  }

  private ensureCanvas(w: number, h: number): HTMLCanvasElement {
    if (!this.canvas) this.canvas = document.createElement('canvas');
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    return this.canvas;
  }

  private async refreshVideoDevices(): Promise<void> { this.devices.set(await listVideoInputDevices()); }

  private stopInternal(): void {
    this.scheduler?.stop(); this.scheduler = null; this.detachRecovery?.(); this.detachRecovery = null;
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
    if (this.videoEl) this.videoEl.srcObject = null;
    if (this.lease) { globalCameraLeaseManager.release(this.lease.leaseId); this.lease = null; }
    this.isActive.set(false); this.isInitializing.set(false); this.torchEnabled.set(false);
    this.activeOwnerId.set(null); this.activeFps.set(0); this.presence = resetPresenceState(); this.consensus.reset();
  }
}
