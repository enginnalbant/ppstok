import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, input, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpCameraObservationService } from '../services/aisrp-camera-observation.service';
import { AisrpCameraService, AisrpLiveVisionService, AisrpPlatformService, type AisrpLabelTemplateId, type CameraDetectionEvent, recordCameraInitMetric } from '../../../core/aisrp/aisrp.barrel';
import type { AisrpInputChannel } from '../../../models';

const CAMERA_OWNER_ID = 'aisrp-center';

@Component({
  selector: 'app-aisrp-camera-stage',
  imports: [MatIconModule],
  templateUrl: './aisrp-camera-stage.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AisrpCameraStageComponent implements OnDestroy {
  readonly platform = inject(AisrpPlatformService);
  readonly camera = inject(AisrpCameraService);
  readonly liveVision = inject(AisrpLiveVisionService);
  readonly cameraObservation = inject(AisrpCameraObservationService);
  readonly selectedChannel = input<AisrpInputChannel>('camera');

  private readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('scannerVideo');
  readonly hidEnabled = signal(false);
  readonly manualInput = signal('');
  readonly manualMode = signal<'manual' | 'label' | 'qr'>('manual');
  readonly stageMessage = signal<string | null>(null);
  readonly isBatchReading = signal(false);
  readonly labelTemplate = signal<AisrpLabelTemplateId>('auto');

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
      this.liveVision.stop();
      this.camera.stop(CAMERA_OWNER_ID);
      return;
    }
    const videoEl = this.videoRef()?.nativeElement;
    if (!videoEl) {
      this.stageMessage.set('Video bileşeni hazırlanamadı.');
      return;
    }
    this.stageMessage.set(null);
    const ok = await this.camera.start(CAMERA_OWNER_ID, videoEl, ev => this.handleDetection(ev));
    if (ok) {
      this.liveVision.start(async (text, imageDataUrl) => {
        await this.cameraObservation.resolve(text, imageDataUrl);
      }, () => this.labelTemplate());
      this.platform.telemetry.update(t => recordCameraInitMetric(t, this.camera.lastInitDurationMs(), 'aisrp-camera'));
    }
  }

  private handleDetection(ev: CameraDetectionEvent): void {
    const channel: AisrpInputChannel = ev.symbology === 'QR_CODE' ? 'qr' : 'barcode';
    const result = this.platform.processInput(channel, ev.rawValue, { format: ev.symbology, decodeDurationMs: ev.decodeDurationMs });
    if (result.status === 'exact_match') this.camera.markCatalogMatch(ev.rawValue, ev.symbology);
  }

  async captureLabelOcr(): Promise<void> {
    this.stageMessage.set(null);
    if (!this.camera.isActive()) {
      this.stageMessage.set('Etiket OCR için önce kamerayı başlatın.');
      return;
    }
    const evidence = await this.camera.captureCurrentFrameEvidence(this.labelTemplate());
    if (!evidence.text && !evidence.imageDataUrl) {
      this.stageMessage.set('Karede okunabilir etiket veya görüntü tespit edilemedi.');
      return;
    }
    const result = await this.cameraObservation.resolve(evidence.text, evidence.imageDataUrl);
    this.stageMessage.set(result?.status === 'exact_match'
      ? `Etiket doğrulandı: ${result.candidate?.productCode ?? result.matchedProductId ?? 'stok eşleşmesi'}`
      : result?.status === 'ambiguous_match'
        ? 'Etiket okundu ancak eşleşme belirsiz. Stok otomatik eklenmedi; onay gerekiyor.'
        : 'Etiketten güvenilir stok eşleşmesi bulunamadı. Hiçbir stok eklenmedi.');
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
          this.platform.processInput('image', res.decoded.rawValue, {
            format: res.decoded.symbology,
            decodeDurationMs: res.decoded.durationMs
          });
          processed++;
        } else if (res.ocrText) {
          this.platform.analyzeLabelText(res.ocrText, 'image');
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
    this.liveVision.stop();
    this.camera.stop(CAMERA_OWNER_ID);
    this.camera.detachHidListener();
  }
}
