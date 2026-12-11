import { Injectable, signal } from '@angular/core';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import type { StokKarti } from '../../../models';
import {
  readLabelFromImageFile,
  readLabelFromVideoFrame,
  type DualZoneImageReadResult
} from '../engines/barcode-image-reader.utils';
import {
  resolveLabelReading,
  type LabelMatchResult,
  type LabelReadingInput
} from '../engines/barcode-label-ocr.utils';

export type ScannerScanMode = 'single' | 'continuous';
export type ScannerErrorKind = 'permission_denied' | 'not_found' | 'in_use' | 'insecure_context' | 'unknown';

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

const SUPPORTED_FORMATS = [
  BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.QR_CODE, BarcodeFormat.ITF
];

@Injectable({ providedIn: 'root' })
export class BarcodeScannerService {
  private reader: BrowserMultiFormatReader | null = null;
  private controls: IScannerControls | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private lastCode = '';
  private lastTimeMs = 0;

  readonly isActive = signal<boolean>(false);
  readonly isInitializing = signal<boolean>(false);
  readonly isReadingLabel = signal<boolean>(false);
  readonly scanMode = signal<ScannerScanMode>('continuous');
  readonly cooldownMs = signal<number>(1500);
  readonly devices = signal<CameraDeviceOption[]>([]);
  readonly selectedDeviceId = signal<string>('');
  readonly torchSupported = signal<boolean>(false);
  readonly torchEnabled = signal<boolean>(false);
  readonly errorKind = signal<ScannerErrorKind | null>(null);
  readonly errorMessage = signal<string>('');
  readonly lastLabelReading = signal<DualZoneImageReadResult | null>(null);

  private createReader(): BrowserMultiFormatReader {
    const hints = new Map<DecodeHintType, unknown>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_FORMATS);
    hints.set(DecodeHintType.TRY_HARDER, true);
    return new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 250, delayBetweenScanSuccess: 350 });
  }

  private pickPreferredDevice(list: MediaDeviceInfo[]): string {
    const rear = list.find(d => /back|rear|environment|arka/i.test(d.label || ''));
    return rear?.deviceId || list[0]?.deviceId || '';
  }

  async start(
    videoEl: HTMLVideoElement,
    onDecoded: (rawText: string) => void,
    requestedDeviceId?: string
  ): Promise<void> {
    this.stop();
    this.errorKind.set(null);
    this.errorMessage.set('');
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

    this.isInitializing.set(true);
    try {
      this.reader = this.createReader();
      const inputDevices = await BrowserMultiFormatReader.listVideoInputDevices();
      this.devices.set(inputDevices.map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Kamera ${i + 1}` })));

      const targetDevice = requestedDeviceId || this.selectedDeviceId() || this.pickPreferredDevice(inputDevices);
      if (targetDevice) this.selectedDeviceId.set(targetDevice);

      const constraints: MediaStreamConstraints = targetDevice
        ? { video: { deviceId: { exact: targetDevice }, width: { ideal: 1280 }, height: { ideal: 720 } } }
        : { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } };

      this.controls = await this.reader.decodeFromConstraints(constraints, videoEl, result => {
        if (!result) return;
        const text = result.getText().trim();
        if (!text) return;
        const now = Date.now();
        if (text === this.lastCode && now - this.lastTimeMs < this.cooldownMs()) return;
        this.lastCode = text;
        this.lastTimeMs = now;
        onDecoded(text);
        if (this.scanMode() === 'single') this.stop();
      });

      this.isActive.set(true);
      this.detectTorchCapability(videoEl);
    } catch (err) {
      this.classifyError(err);
      this.stop();
    } finally {
      this.isInitializing.set(false);
    }
  }

  async captureAndReadLabel(knownBarcode = ''): Promise<DualZoneImageReadResult | null> {
    if (!this.videoElement || !this.isActive() || this.isReadingLabel()) return null;
    this.isReadingLabel.set(true);
    try {
      const reading = await readLabelFromVideoFrame(this.videoElement, this.reader, knownBarcode);
      this.lastLabelReading.set(reading);
      return reading;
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
    const stream = videoEl.srcObject as MediaStream | null;
    const track = stream?.getVideoTracks()?.[0];
    const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
    this.torchSupported.set(Boolean(caps.torch && this.controls?.switchTorch));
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

  async switchCamera(deviceId: string, onDecoded: (rawText: string) => void): Promise<void> {
    this.selectedDeviceId.set(deviceId);
    if (this.videoElement) await this.start(this.videoElement, onDecoded, deviceId);
  }

  stop(): void {
    try { this.controls?.stop(); } catch { /* ignore teardown race */ }
    this.controls = null;
    const stream = this.videoElement?.srcObject as MediaStream | null;
    stream?.getTracks().forEach(t => t.stop());
    if (this.videoElement) this.videoElement.srcObject = null;
    this.isActive.set(false);
    this.isInitializing.set(false);
    this.torchEnabled.set(false);
    this.torchSupported.set(false);
  }

  resolveDualLabel(reading: LabelReadingInput, parts: StokKarti[], barcodePrefix: string): LabelMatchResult {
    return resolveLabelReading(reading, parts, barcodePrefix);
  }

  resolveProduct(raw: string, parts: StokKarti[], barcodePrefix: string): StokKarti | null {
    const res = resolveLabelReading({ productCodeText: raw, barcodeValue: raw }, parts, barcodePrefix);
    return res.part;
  }

  private classifyError(err: unknown): void {
    const name = err instanceof Error ? err.name : '';
    const msg = err instanceof Error ? err.message : String(err);
    if (name === 'NotAllowedError' || /permission|denied/i.test(msg)) {
      this.errorKind.set('permission_denied');
      this.errorMessage.set('Kamera izni reddedildi. Tarayıcı ayarlarından izin verin veya etiket fotoğrafı yükleyin.');
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /not found|no video/i.test(msg)) {
      this.errorKind.set('not_found');
      this.errorMessage.set('Cihazda kullanılabilir kamera bulunamadı. Etiket fotoğrafı yükleyerek okuyabilirsiniz.');
    } else if (name === 'NotReadableError' || name === 'TrackStartError' || /in use|busy/i.test(msg)) {
      this.errorKind.set('in_use');
      this.errorMessage.set('Kamera başka bir uygulama veya sekme tarafından kullanılıyor.');
    } else {
      this.errorKind.set('unknown');
      this.errorMessage.set(`Kamera başlatılamadı: ${msg}`);
    }
  }
}
