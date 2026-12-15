import { Injectable, signal } from '@angular/core';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { DecodeHintType } from '@zxing/library';
import { globalCameraLeaseManager, type CameraLease } from '../../../core/aisrp/capture/camera-controller.utils';
import type { StokKarti } from '../../../models';
import {
  acquireScreenWakeLock, applyContinuousFocusIfSupported, attachVisibilityPause, buildCameraConstraints,
  classifyCameraError, filterValidCameraDevices, hasTorchCapability, isRearCameraLabel, pickPreferredRearDevice,
  SUPPORTED_BARCODE_FORMATS, type CameraDeviceOption, type ScannerErrorKind, type ScannerScanMode, type ScreenWakeLockHandle
} from '../engines/barcode-camera-helpers.utils';
import { readLabelFromImageFile, readLabelFromVideoFrame, warmOcrWorker, type DualZoneImageReadResult } from '../engines/barcode-image-reader.utils';
import { resolveLabelReading, type LabelMatchResult, type LabelReadingInput } from '../engines/barcode-label-ocr.utils';
import { OCR_FALLBACK_NOTICE_TR } from '../engines/wizard-live-scan.utils';

export type { CameraDeviceOption, ScannerErrorKind, ScannerScanMode };

@Injectable({ providedIn: 'root' })
export class BarcodeScannerService {
  private reader: BrowserMultiFormatReader | null = null;
  private controls: IScannerControls | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private lease: CameraLease | null = null;
  private wakeLock: ScreenWakeLockHandle | null = null;
  private detachVisibility: (() => void) | null = null;
  private lastCode = '';
  private lastTimeMs = 0;
  private userExplicitDevice = false;

  readonly isActive = signal(false); readonly isInitializing = signal(false); readonly isReadingLabel = signal(false);
  readonly scanMode = signal<ScannerScanMode>('continuous'); readonly cooldownMs = signal(1500);
  readonly devices = signal<CameraDeviceOption[]>([]); readonly selectedDeviceId = signal('');
  readonly torchSupported = signal(false); readonly torchEnabled = signal(false);
  readonly errorKind = signal<ScannerErrorKind | null>(null); readonly errorMessage = signal('');
  readonly lastOcrFailed = signal(false); readonly lastLabelReading = signal<DualZoneImageReadResult | null>(null);

  private createReader(): BrowserMultiFormatReader {
    const hints = new Map<DecodeHintType, unknown>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_BARCODE_FORMATS);
    hints.set(DecodeHintType.TRY_HARDER, true);
    return new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 250, delayBetweenScanSuccess: 350 });
  }

  private async openStream(
    videoEl: HTMLVideoElement,
    onDecoded: (rawText: string) => void | Promise<void>,
    targetDevice: string
  ): Promise<IScannerControls> {
    const decodeCallback = (result: { getText(): string } | undefined | null) => {
      if (!result) return;
      const text = result.getText().trim();
      if (!text) return;
      const now = Date.now();
      if (text === this.lastCode && now - this.lastTimeMs < this.cooldownMs()) return;
      this.lastCode = text;
      this.lastTimeMs = now;
      try {
        void Promise.resolve(onDecoded(text)).catch(() => undefined);
      } catch {
        // Never allow decode callback errors to escape
      }
      if (this.scanMode() === 'single') this.stop();
    };

    try {
      return await this.reader!.decodeFromConstraints(buildCameraConstraints(targetDevice), videoEl, decodeCallback);
    } catch (err) {
      if (targetDevice && err instanceof Error && err.name === 'OverconstrainedError') {
        this.selectedDeviceId.set('');
        return await this.reader!.decodeFromConstraints(buildCameraConstraints(), videoEl, decodeCallback);
      }
      throw err;
    }
  }

  async start(
    videoEl: HTMLVideoElement,
    onDecoded: (rawText: string) => void | Promise<void>,
    requestedDeviceId?: string,
    isRearAutoSwitch = false
  ): Promise<void> {
    this.stop();
    this.errorKind.set(null);
    this.errorMessage.set('');
    this.lastOcrFailed.set(false);
    this.videoElement = videoEl;

    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.errorKind.set('not_found');
      this.errorMessage.set('Bu tarayıcıda kamera donanımı desteklenmiyor. Etiket fotoğrafı yükleyerek okuyabilirsiniz.');
      return;
    }
    if (!window.isSecureContext) {
      this.errorKind.set('insecure_context');
      this.errorMessage.set('Kamera erişimi yalnızca HTTPS veya localhost güvenli bağlamında çalışır.');
      return;
    }

    const acquired = globalCameraLeaseManager.acquire('wizard-barcode-scanner', { deviceId: requestedDeviceId, preempt: true, onRevoke: () => this.stop() });
    if (!acquired.granted || !acquired.lease) {
      this.errorKind.set('in_use');
      this.errorMessage.set(acquired.reason || 'Kamera başka bir modül tarafından kullanılıyor.');
      return;
    }
    this.lease = acquired.lease;
    warmOcrWorker();
    this.isInitializing.set(true);
    try {
      this.reader = this.createReader();
      const initialDevices = filterValidCameraDevices(await BrowserMultiFormatReader.listVideoInputDevices());
      this.devices.set(initialDevices);
      const cleanRequested = (requestedDeviceId || '').trim();
      const targetDevice = cleanRequested || this.selectedDeviceId() || pickPreferredRearDevice(initialDevices);
      if (targetDevice) this.selectedDeviceId.set(targetDevice);

      this.controls = await this.openStream(videoEl, onDecoded, targetDevice);
      this.isActive.set(true);
      applyContinuousFocusIfSupported(videoEl);
      this.detectTorchCapability(videoEl);
      this.detachVisibility = attachVisibilityPause(() => this.stop());
      void acquireScreenWakeLock().then(lock => { if (this.isActive()) this.wakeLock = lock; else void lock?.release(); });

      // Re-enumerate after permission grant so real deviceIds and rear labels are available
      const refreshed = filterValidCameraDevices(await BrowserMultiFormatReader.listVideoInputDevices());
      if (refreshed.length > 0) this.devices.set(refreshed);
      const stream = videoEl.srcObject as MediaStream | null;
      const activeId = stream?.getVideoTracks?.()?.[0]?.getSettings?.().deviceId || targetDevice;
      if (activeId) this.selectedDeviceId.set(activeId);

      if (!cleanRequested && !this.userExplicitDevice && !isRearAutoSwitch && refreshed.length > 1) {
        const preferred = pickPreferredRearDevice(refreshed);
        const preferredOpt = refreshed.find(d => d.deviceId === preferred);
        if (preferred && preferred !== activeId && preferredOpt && isRearCameraLabel(preferredOpt.label)) {
          this.isInitializing.set(false);
          await this.start(videoEl, onDecoded, preferred, true);
          return;
        }
      }
    } catch (err) {
      const classified = classifyCameraError(err);
      this.errorKind.set(classified.kind);
      this.errorMessage.set(classified.message);
      this.stop();
    } finally {
      this.isInitializing.set(false);
    }
  }

  async captureAndReadLabel(knownBarcode = ''): Promise<DualZoneImageReadResult | null> {
    if (!this.videoElement || !this.isActive() || this.isReadingLabel()) return null;
    this.isReadingLabel.set(true);
    this.lastOcrFailed.set(false);
    try {
      const reading = await readLabelFromVideoFrame(this.videoElement, this.reader, knownBarcode);
      this.lastLabelReading.set(reading);
      return reading;
    } catch {
      this.lastOcrFailed.set(true);
      if (!knownBarcode) this.errorMessage.set(OCR_FALLBACK_NOTICE_TR);
      return null;
    } finally {
      this.isReadingLabel.set(false);
    }
  }

  async readLabelImageFile(file: File): Promise<DualZoneImageReadResult> {
    this.isReadingLabel.set(true);
    try {
      const reading = await readLabelFromImageFile(file, this.reader);
      this.lastLabelReading.set(reading);
      return reading;
    } finally {
      this.isReadingLabel.set(false);
    }
  }

  private detectTorchCapability(videoEl: HTMLVideoElement): void {
    this.torchSupported.set(hasTorchCapability(videoEl, Boolean(this.controls?.switchTorch)));
    this.torchEnabled.set(false);
  }

  async toggleTorch(): Promise<void> {
    if (!this.controls?.switchTorch || !this.torchSupported()) return;
    const next = !this.torchEnabled();
    try {
      await this.controls.switchTorch(next);
      this.torchEnabled.set(next);
    } catch {
      this.torchSupported.set(false);
    }
  }

  async switchCamera(deviceId: string, onDecoded: (rawText: string) => void | Promise<void>): Promise<void> {
    const cleanId = (deviceId || '').trim();
    if (!cleanId) return;
    const list = this.devices();
    if (list.length > 0 && !list.some(d => d.deviceId === cleanId)) return;
    this.userExplicitDevice = true;
    this.selectedDeviceId.set(cleanId);
    if (this.videoElement) await this.start(this.videoElement, onDecoded, cleanId);
  }

  stop(): void {
    this.detachVisibility?.(); this.detachVisibility = null;
    if (this.wakeLock) { void this.wakeLock.release().catch(() => undefined); this.wakeLock = null; }
    if (this.lease) { globalCameraLeaseManager.release(this.lease.leaseId); this.lease = null; }
    try { this.controls?.stop(); } catch { /* ignore teardown race */ }
    this.controls = null;
    const stream = this.videoElement?.srcObject as MediaStream | null;
    stream?.getTracks().forEach(t => t.stop());
    if (this.videoElement) this.videoElement.srcObject = null;
    this.isActive.set(false); this.isInitializing.set(false); this.torchEnabled.set(false); this.torchSupported.set(false);
  }

  resolveDualLabel(reading: LabelReadingInput, parts: StokKarti[], barcodePrefix: string): LabelMatchResult {
    return resolveLabelReading(reading, parts, barcodePrefix);
  }

  resolveProduct(raw: string, parts: StokKarti[], barcodePrefix: string): StokKarti | null {
    const res = resolveLabelReading({ productCodeText: raw, barcodeValue: raw }, parts, barcodePrefix);
    return res.part;
  }
}
