import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, input, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpCameraService, AisrpPlatformService, AisrpVisualOrchestratorService, type CameraDetectionEvent, recordCameraInitMetric } from '../../../core/aisrp/aisrp.barrel';
import type { AisrpInputChannel, StokKarti } from '../../../models';
import { AisrpVisionToolbarComponent } from './aisrp-vision-toolbar.component';

const CAMERA_OWNER_ID = 'aisrp-center';

@Component({
  selector: 'app-aisrp-camera-stage',
  imports: [MatIconModule, AisrpVisionToolbarComponent],
  templateUrl: './aisrp-camera-stage.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AisrpCameraStageComponent implements OnDestroy {
  readonly platform = inject(AisrpPlatformService);
  readonly camera = inject(AisrpCameraService);
  readonly orchestrator = inject(AisrpVisualOrchestratorService);
  readonly selectedChannel = input<AisrpInputChannel>('camera');

  private readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('scannerVideo');
  readonly hidEnabled = signal(false);
  readonly manualInput = signal('');
  readonly manualMode = signal<'manual' | 'label' | 'qr'>('manual');
  readonly stageMessage = signal<string | null>(null);
  readonly isBatchReading = signal(false);

  readonly hasZoom = computed(() => {
    const r = this.camera.zoomRange();
    return r.max > r.min;
  });

  readonly qualityBadge = computed(() => {
    const q = this.camera.lastQualityReport();
    if (!q) return null;
    if (q.isBlurry) return 'Odak Bulanık';
    if (q.isLowContrast) return 'Düşük Kontrast';
    return 'Görüntü Net';
  });

  async toggleCamera(): Promise<void> {
    if (this.camera.isActive()) {
      this.orchestrator.stopLiveObserver();
      this.camera.stop(CAMERA_OWNER_ID);
      return;
    }
    const videoEl = this.videoRef()?.nativeElement;
    if (!videoEl) { this.stageMessage.set('Video bileşeni hazırlanamadı.'); return; }
    this.stageMessage.set(null);
    const ok = await this.camera.start(CAMERA_OWNER_ID, videoEl, ev => this.handleDetection(ev));
    if (ok) {
      this.orchestrator.startLiveObserver();
      this.platform.telemetry.update(t => recordCameraInitMetric(t, this.camera.lastInitDurationMs(), 'aisrp-camera'));
    }
  }

  private handleDetection(ev: CameraDetectionEvent): void {
    this.orchestrator.handleCameraBarcode(ev);
  }

  toggleAiObserver(): void {
    this.orchestrator.aiObserverEnabled.update(v => !v);
  }

  confirmVisualCandidate(product: StokKarti): void {
    this.orchestrator.confirmVisualCandidate(product, true);
    this.stageMessage.set(`${product.productCode} doğrulandı ve öğrenildi.`);
  }

  async onDeviceChange(deviceId: string): Promise<void> { await this.camera.switchCamera(deviceId); }
  async onZoomChange(rawValue: string): Promise<void> { const val = Number(rawValue); if (Number.isFinite(val)) await this.camera.setZoom(val); }

  async captureLabelOcr(): Promise<void> {
    this.stageMessage.set(null);
    if (!this.camera.isActive()) { this.stageMessage.set('Etiket OCR için önce kamerayı başlatın.'); return; }
    const res = await this.orchestrator.observeLiveFrame(undefined, true);
    if (!res) { this.stageMessage.set('Kamera karesi hazır değil; lütfen tekrar deneyin.'); return; }
    this.stageMessage.set(res.explanation);
  }

  async onImageFilesSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement | null;
    const files = inputEl?.files ? Array.from(inputEl.files) : [];
    if (files.length === 0) return;
    this.isBatchReading.set(true);
    this.stageMessage.set(`${files.length} görsel işleniyor...`);
    let processed = 0;
    try {
      for (const file of files) {
        const res = await this.camera.readImageFile(file);
        if (res.decoded) {
          this.orchestrator.handleCameraBarcode({
            rawValue: res.decoded.rawValue, symbology: res.decoded.symbology,
            decodeDurationMs: res.decoded.durationMs, backend: res.decoded.backend, enhanced: false
          });
          processed++;
        } else if (res.observation) {
          const match = this.orchestrator.evaluateObservation(res.observation);
          if (match.autoSelectAllowed && match.selected) this.platform.processInput('image', match.selected.productCode);
          processed++;
        }
      }
      this.stageMessage.set(processed > 0 ? `${processed}/${files.length} görsel çözümlendi.` : 'Görsellerde barkod veya etiket bulunamadı.');
    } finally {
      this.isBatchReading.set(false);
      if (inputEl) inputEl.value = '';
    }
  }

  toggleHidListener(): void {
    const next = !this.hidEnabled();
    this.hidEnabled.set(next);
    if (next) {
      this.platform.activeChannel.set('hid');
      this.camera.attachHidListener(payload => {
        this.platform.processInput('hid', payload.normalizedValue, { decodeDurationMs: payload.durationMs });
      });
      this.stageMessage.set('HID Klavye-Wedge okuyucu dinleniyor.');
    } else {
      this.camera.detachHidListener();
      this.stageMessage.set(null);
    }
  }

  submitManualInput(): void {
    const value = this.manualInput().trim();
    if (!value) return;
    this.stageMessage.set(null);
    const mode = this.manualMode();
    if (mode === 'label') {
      this.platform.analyzeLabelText(value, 'label');
    } else {
      const channel: AisrpInputChannel = mode === 'qr' ? 'qr' : this.selectedChannel() === 'ocr' ? 'ocr' : 'manual';
      this.platform.processInput(channel, value, mode === 'qr' ? { format: 'QR_CODE' } : {});
    }
    this.manualInput.set('');
  }

  ngOnDestroy(): void {
    this.orchestrator.stopLiveObserver();
    this.camera.stop(CAMERA_OWNER_ID);
    this.camera.detachHidListener();
  }
}
