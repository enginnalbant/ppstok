import { Injectable, OnDestroy, signal } from '@angular/core';
import type { BarcodeSymbology, ImageQualityReport, ScanPresenceState } from '../../../models';
import {
  type AdaptiveFrameScheduler, type CameraLease, applyCameraTrackControl, attachStreamInterruptionRecovery,
  buildCameraConstraints, createAdaptiveFrameScheduler, globalCameraLeaseManager, probeCameraCapabilities
} from '../capture/camera-controller.utils';
import { HidScannerBuffer, type HidScanPayload } from '../capture/hid-scanner.utils';
import { type DecodedBarcodeFrame, UnifiedBarcodeDecoderAdapter } from '../recognition/decoder-adapter.utils';
import { analyzeImageQuality, calculateSafeRoiAndScale, enhanceImageDataForDecode } from '../vision/image-quality.utils';
import { createPresenceState, normalizePresenceSignature, observeEmptyFrame, observeFrameDetection, resetPresenceState } from '../sessions/presence-fsm.utils';

export interface CameraDetectionEvent { rawValue: string; symbology: BarcodeSymbology; decodeDurationMs: number; backend: string; enhanced: boolean; }
export interface CameraZoomRange { min: number; max: number; step: number; }
export interface ImageFileReadResult { decoded: DecodedBarcodeFrame | null; ocrText?: string; }

@Injectable({ providedIn: 'root' })
export class AisrpCameraService implements OnDestroy {
  readonly isActive = signal(false);
  readonly isInitializing = signal(false);
  readonly isProcessingOcr = signal(false);
  readonly devices = signal<MediaDeviceInfo[]>([]);
  readonly selectedDeviceId = signal<string | null>(null);
  readonly torchSupported = signal(false);
  readonly torchEnabled = signal(false);
  readonly zoomRange = signal<CameraZoomRange>({ min: 1, max: 1, step: 0.1 });
  readonly zoomLevel = signal(1);
  readonly errorMessage = signal<string | null>(null);
  readonly activeOwnerId = signal<string | null>(null);
  readonly lastQualityReport = signal<ImageQualityReport | null>(null);
  readonly activeFps = signal(0);
  readonly lastInitDurationMs = signal(0);

  private lease: CameraLease | null = null;
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private onEventCb: ((ev: CameraDetectionEvent) => void) | null = null;
  private scheduler: AdaptiveFrameScheduler | null = null;
  private detachRecovery: (() => void) | null = null;
  private readonly decoder = new UnifiedBarcodeDecoderAdapter({ preferNative: true });
  private presence: ScanPresenceState = createPresenceState();
  private canvas: HTMLCanvasElement | null = null;
  private readonly hidBuffer = new HidScannerBuffer();
  private hidListener: ((ev: KeyboardEvent) => void) | null = null;
  private ocrWorker: Awaited<ReturnType<typeof import('tesseract.js').createWorker>> | null = null;
  private resolvedBarcodeSignature: string | null = null;
  private lastResolvedBarcodeAt = 0;

  async start(ownerId: string, videoEl: HTMLVideoElement, onEvent: (event: CameraDetectionEvent) => void, deviceId?: string): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) { this.errorMessage.set('Bu tarayıcıda kamera erişimi desteklenmiyor.'); return false; }
    this.stopInternal();
    const acquired = globalCameraLeaseManager.acquire(ownerId, { deviceId, preempt: true, onRevoke: () => this.stopInternal() });
    if (!acquired.granted || !acquired.lease) { this.errorMessage.set(acquired.reason ?? 'Kamera başka bir bileşen tarafından kullanılıyor.'); return false; }
    const startedAt = performance.now();
    this.lease = acquired.lease; this.activeOwnerId.set(ownerId); this.videoEl = videoEl; this.onEventCb = onEvent;
    this.isInitializing.set(true); this.errorMessage.set(null);
    try {
      await this.decoder.init();
      const stream = await navigator.mediaDevices.getUserMedia(buildCameraConstraints({ deviceId: deviceId ?? this.selectedDeviceId() ?? undefined, facingMode: 'environment' }));
      if (!this.lease || !globalCameraLeaseManager.isOwner(this.lease.leaseId)) { stream.getTracks().forEach(t => t.stop()); return false; }
      this.stream = stream; videoEl.srcObject = stream; videoEl.setAttribute('playsinline', 'true'); await videoEl.play();
      const track = stream.getVideoTracks()[0];
      const caps = probeCameraCapabilities(track);
      this.torchSupported.set(caps.torch); this.torchEnabled.set(false);
      this.zoomRange.set({ min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step }); this.zoomLevel.set(caps.zoom.current);
      if (caps.autofocus) void applyCameraTrackControl(track, { focusMode: 'continuous' });
      const activeDevId = track?.getSettings?.().deviceId;
      if (activeDevId) this.selectedDeviceId.set(activeDevId);
      await this.refreshVideoDevices();
      this.detachRecovery = attachStreamInterruptionRecovery(stream, () => { this.errorMessage.set('Kamera akışı kesildi.'); this.stopInternal(); });
      this.presence = resetPresenceState();
      this.scheduler = createAdaptiveFrameScheduler(videoEl as unknown as Parameters<typeof createAdaptiveFrameScheduler>[0], { minIntervalMs: 100, maxIntervalMs: 200, initialIntervalMs: 140, onFrame: () => this.processVideoFrame() });
      this.scheduler.start();
      this.isActive.set(true); this.lastInitDurationMs.set(Math.round(performance.now() - startedAt));
      return true;
    } catch (err) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Kamera başlatılamadı.');
      this.stopInternal(); return false;
    } finally { this.isInitializing.set(false); }
  }

  stop(ownerId?: string): void {
    if (ownerId && this.activeOwnerId() && this.activeOwnerId() !== ownerId) return;
    this.stopInternal();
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
    const track = this.stream?.getVideoTracks()[0];
    const r = this.zoomRange();
    if (!track || r.max <= r.min) return false;
    const clamped = Math.min(r.max, Math.max(r.min, val));
    const ok = await applyCameraTrackControl(track, { zoom: clamped });
    if (ok) this.zoomLevel.set(clamped);
    return ok;
  }

  async switchCamera(deviceId: string): Promise<boolean> {
    this.selectedDeviceId.set(deviceId);
    const owner = this.activeOwnerId();
    return this.isActive() && owner && this.videoEl && this.onEventCb ? this.start(owner, this.videoEl, this.onEventCb, deviceId) : true;
  }

  async captureCurrentFrameForOcr(): Promise<string> {
    const v = this.videoEl;
    if (!v || v.readyState < 2 || !v.videoWidth || !v.videoHeight || typeof document === 'undefined') return '';
    const roi = calculateSafeRoiAndScale(v.videoWidth, v.videoHeight, { x: 0.08, y: 0.12, width: 0.84, height: 0.76 }, 1280);
    const canvas = document.createElement('canvas'); canvas.width = roi.targetWidth; canvas.height = roi.targetHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '';
    ctx.drawImage(v, roi.crop.x, roi.crop.y, roi.crop.width, roi.crop.height, 0, 0, roi.targetWidth, roi.targetHeight);
    return this.runOcrWithEnhancement(canvas, ctx, ctx.getImageData(0, 0, canvas.width, canvas.height));
  }

  markCatalogMatch(rawValue: string, symbology: BarcodeSymbology): void {
    this.resolvedBarcodeSignature = normalizePresenceSignature(rawValue, symbology);
    this.lastResolvedBarcodeAt = Date.now();
  }

  hasRecentCatalogMatch(windowMs = 2400): boolean {
    return Boolean(this.resolvedBarcodeSignature) && Date.now() - this.lastResolvedBarcodeAt < windowMs;
  }

  async readImageFile(file: File): Promise<ImageFileReadResult> {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return { decoded: null };
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => { const el = new Image(); el.onload = () => res(el); el.onerror = () => rej(new Error('Görsel okunamadı.')); el.src = url; });
      const roi = calculateSafeRoiAndScale(img.naturalWidth || img.width, img.naturalHeight || img.height, { x: 0, y: 0, width: 1, height: 1 }, 1280);
      const canvas = this.ensureCanvas(roi.targetWidth, roi.targetHeight);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return { decoded: null };
      ctx.drawImage(img, 0, 0, roi.targetWidth, roi.targetHeight);
      await this.decoder.init();
      const imageData = ctx.getImageData(0, 0, roi.targetWidth, roi.targetHeight);
      const { decoded } = await this.decodeWithSelectiveEnhance(canvas, ctx, imageData);
      if (decoded) return { decoded };
      return { decoded: null, ocrText: await this.runOcrWithEnhancement(canvas, ctx, imageData) };
    } finally { URL.revokeObjectURL(url); }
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

  ngOnDestroy(): void { this.stopInternal(); this.detachHidListener(); this.decoder.dispose(); void this.ocrWorker?.terminate(); }

  private async processVideoFrame(): Promise<void> {
    const frame = this.drawVideoFrame(960);
    if (!frame) return;
    if (this.scheduler) this.activeFps.set(Math.round(1000 / Math.max(1, this.scheduler.getIntervalMs())));
    const { decoded, enhanced } = await this.decodeWithSelectiveEnhance(frame.canvas, frame.ctx, frame.imageData);
    if (!decoded) { this.presence = observeEmptyFrame(this.presence).state; return; }
    const signature = normalizePresenceSignature(decoded.rawValue, decoded.symbology);
    if (this.resolvedBarcodeSignature === signature) this.lastResolvedBarcodeAt = Date.now();
    const decision = observeFrameDetection(this.presence, signature);
    this.presence = decision.state;
    if (decision.shouldEmit) this.onEventCb?.({ rawValue: decoded.rawValue, symbology: decoded.symbology, decodeDurationMs: decoded.durationMs, backend: decoded.backend, enhanced });
  }

  private async decodeWithSelectiveEnhance(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, imageData: ImageData): Promise<{ decoded: DecodedBarcodeFrame | null; enhanced: boolean }> {
    const first = await this.decoder.decode(canvas);
    if (first) return { decoded: first, enhanced: false };
    const report = analyzeImageQuality(imageData);
    this.lastQualityReport.set(report);
    if (!report.needsEnhancement) return { decoded: null, enhanced: false };
    const enh = enhanceImageDataForDecode(imageData, 'contrast');
    ctx.putImageData(new ImageData(new Uint8ClampedArray(enh.data), enh.width, enh.height), 0, 0);
    const second = await this.decoder.decode(canvas);
    return { decoded: second, enhanced: Boolean(second) };
  }

  private async runOcrWithEnhancement(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, imageData: ImageData): Promise<string> {
    if (this.isProcessingOcr()) return '';
    this.isProcessingOcr.set(true);
    try {
      const report = analyzeImageQuality(imageData);
      this.lastQualityReport.set(report);
      if (report.needsEnhancement) {
        const enh = enhanceImageDataForDecode(imageData, 'contrast');
        ctx.putImageData(new ImageData(new Uint8ClampedArray(enh.data), enh.width, enh.height), 0, 0);
      }
      const { createWorker } = await import('tesseract.js');
      this.ocrWorker ??= await createWorker('tur+eng');
      return (await this.ocrWorker.recognize(canvas)).data.text.trim();
    } catch { return ''; } finally { this.isProcessingOcr.set(false); }
  }

  private drawVideoFrame(maxDim: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; imageData: ImageData } | null {
    const v = this.videoEl;
    if (!v || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0 || typeof document === 'undefined') return null;
    const roi = calculateSafeRoiAndScale(v.videoWidth, v.videoHeight, { x: 0.08, y: 0.12, width: 0.84, height: 0.76 }, maxDim);
    const canvas = this.ensureCanvas(roi.targetWidth, roi.targetHeight);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(v, roi.crop.x, roi.crop.y, roi.crop.width, roi.crop.height, 0, 0, roi.targetWidth, roi.targetHeight);
    return { canvas, ctx, imageData: ctx.getImageData(0, 0, roi.targetWidth, roi.targetHeight) };
  }

  private ensureCanvas(w: number, h: number): HTMLCanvasElement {
    if (!this.canvas) this.canvas = document.createElement('canvas');
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    return this.canvas;
  }

  private async refreshVideoDevices(): Promise<void> {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try { this.devices.set((await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput')); } catch { /* ignore */ }
  }

  private stopInternal(): void {
    this.scheduler?.stop(); this.scheduler = null; this.detachRecovery?.(); this.detachRecovery = null;
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
    if (this.videoEl) this.videoEl.srcObject = null;
    if (this.lease) { globalCameraLeaseManager.release(this.lease.leaseId); this.lease = null; }
    this.isActive.set(false); this.isInitializing.set(false); this.torchEnabled.set(false);
    this.activeOwnerId.set(null); this.activeFps.set(0); this.presence = resetPresenceState();
    this.resolvedBarcodeSignature = null; this.lastResolvedBarcodeAt = 0;
  }
}
