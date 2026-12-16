import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  AisrpCameraService, AisrpPlatformService, AisrpVisualOrchestratorService,
  SCAN_REGION_SPECS, type CameraScanMode, type ScanRegionPreset, recordCameraInitMetric
} from '../../../core/aisrp/aisrp.barrel';
import type { AisrpInputChannel, StokKarti } from '../../../models';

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
  readonly orchestrator = inject(AisrpVisualOrchestratorService);
  readonly selectedChannel = input<AisrpInputChannel>('camera');

  private readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('scannerVideo');
  readonly hidEnabled = signal(false); readonly manualInput = signal(''); readonly manualMode = signal<'manual' | 'label' | 'qr'>('manual');
  readonly stageMessage = signal<string | null>(null); readonly isBatchReading = signal(false);
  readonly showGuides = signal(true); readonly cameraFocusMode = signal(false); readonly showOptics = signal(false);
  readonly focusPoint = signal<{ xPct: number; yPct: number } | null>(null);
  readonly scanFlashActive = signal(false);
  private focusTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPulse = 0;

  readonly scanModes: readonly { id: CameraScanMode; label: string }[] = [
    { id: 'auto_smart', label: 'Akıllı Hibrit' }, { id: 'barcode_fast', label: 'Hızlı Barkod' },
    { id: 'label_ocr', label: 'Etiket OCR' }, { id: 'deep_ai_inspect', label: 'Derin AI' },
  ];
  readonly regionPresets: readonly { id: ScanRegionPreset; label: string }[] = [
    { id: 'single_10x3', label: '10×3 cm' }, { id: 'multi_10x6', label: 'Çoklu Alan' }, { id: 'full', label: 'Tam Kare' },
  ];

  readonly activeRegionSpec = computed(() => SCAN_REGION_SPECS[this.camera.scanRegionPreset()]);
  readonly hasZoom = computed(() => this.camera.capabilities().zoom.supported);
  readonly multiCount = computed(() => this.platform.session().items.length);
  readonly lastSpeedMs = computed(() => this.orchestrator.lastObservation()?.durationMs ?? this.camera.lastInitDurationMs());
  readonly focusLabel = computed(() => {
    const s = this.camera.focusStatus();
    return s === 'continuous' ? 'AF' : s === 'single-shot' ? 'Odak' : s === 'manual' ? 'Manuel' : null;
  });

  constructor() {
    effect(() => {
      const seq = this.orchestrator.scanPulseSeq();
      if (seq > this.lastPulse) {
        this.lastPulse = seq;
        this.scanFlashActive.set(true);
        if (this.flashTimer) clearTimeout(this.flashTimer);
        this.flashTimer = setTimeout(() => this.scanFlashActive.set(false), 550);
      }
    });
  }

  async toggleCamera(enterFocus = true): Promise<void> {
    if (this.camera.isActive()) {
      this.orchestrator.stopLiveObserver(); this.camera.stop(CAMERA_OWNER_ID);
      this.cameraFocusMode.set(false); return;
    }
    const videoEl = this.videoRef()?.nativeElement;
    if (!videoEl) { this.stageMessage.set('Video bileşeni hazırlanamadı.'); return; }
    this.stageMessage.set(null);
    if (enterFocus) this.cameraFocusMode.set(true);
    const ok = await this.camera.start(CAMERA_OWNER_ID, videoEl, ev => this.orchestrator.handleCameraBarcode(ev));
    if (ok) {
      this.orchestrator.startLiveObserver();
      this.platform.telemetry.update(t => recordCameraInitMetric(t, this.camera.lastInitDurationMs(), 'aisrp-camera'));
    } else {
      this.cameraFocusMode.set(false);
    }
  }

  toggleSessionMode(): void {
    this.orchestrator.setSessionModeWithRoi(this.platform.session().mode === 'single' ? 'sequential' : 'single');
  }

  setRegionPreset(preset: ScanRegionPreset): void {
    this.camera.scanRegionPreset.set(preset);
    if (preset === 'single_10x3' && this.platform.session().mode !== 'single') this.orchestrator.setSessionModeWithRoi('single');
    if (preset === 'multi_10x6' && this.platform.session().mode !== 'sequential') this.orchestrator.setSessionModeWithRoi('sequential');
  }

  async onViewportTap(ev: MouseEvent): Promise<void> {
    if (!this.camera.isActive()) return;
    const host = ev.currentTarget as HTMLElement | null;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const nx = Math.max(0.05, Math.min(0.95, (ev.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0.05, Math.min(0.95, (ev.clientY - rect.top) / Math.max(1, rect.height)));
    this.focusPoint.set({ xPct: Math.round(nx * 100), yPct: Math.round(ny * 100) });
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.focusTimer = setTimeout(() => this.focusPoint.set(null), 900);
    await this.camera.focusAtPoint(nx, ny);
    if (!this.orchestrator.isObservingFrame() && !this.orchestrator.singleLockedProduct()) void this.orchestrator.observeLiveFrame(undefined, false);
  }

  confirmVisualCandidate(product: StokKarti): void {
    this.orchestrator.confirmVisualCandidate(product, true);
    this.stageMessage.set(`${product.productCode} doğrulandı.`);
  }

  async onDeviceChange(deviceId: string): Promise<void> { await this.camera.switchCamera(deviceId); }
  async onZoomChange(raw: string): Promise<void> { const v = Number(raw); if (Number.isFinite(v)) await this.camera.setZoom(v); }
  async onManualFocusChange(raw: string): Promise<void> { const v = Number(raw); if (Number.isFinite(v)) await this.camera.setManualFocusDistance(v); }
  async onExposureChange(raw: string): Promise<void> { const v = Number(raw); if (Number.isFinite(v)) await this.camera.setExposureCompensation(v); }

  async captureLabelOcr(): Promise<void> {
    this.stageMessage.set(null);
    if (!this.camera.isActive()) { await this.toggleCamera(true); return; }
    const res = await this.orchestrator.observeLiveFrame(undefined, true);
    this.stageMessage.set(res ? res.explanation : 'Kamera karesi hazır değil; lütfen tekrar deneyin.');
  }

  async onImageFilesSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement | null;
    const files = inputEl?.files ? Array.from(inputEl.files) : [];
    if (files.length === 0) return;
    this.isBatchReading.set(true); this.stageMessage.set(`${files.length} görsel işleniyor...`);
    let processed = 0;
    try {
      for (const file of files) {
        const res = await this.camera.readImageFile(file);
        if (res.decoded) {
          this.orchestrator.handleCameraBarcode({ rawValue: res.decoded.rawValue, symbology: res.decoded.symbology, decodeDurationMs: res.decoded.durationMs, backend: res.decoded.backend, enhanced: false });
          processed++;
        } else if (res.observation) {
          const match = this.orchestrator.evaluateObservation(res.observation);
          if (match.autoSelectAllowed && match.selected) this.platform.processInput('image', match.selected.productCode);
          processed++;
        }
      }
      this.stageMessage.set(processed > 0 ? `${processed}/${files.length} görsel çözümlendi.` : 'Görsellerde barkod veya etiket bulunamadı.');
    } finally { this.isBatchReading.set(false); if (inputEl) inputEl.value = ''; }
  }

  toggleHidListener(): void {
    const next = !this.hidEnabled(); this.hidEnabled.set(next);
    if (next) {
      this.platform.activeChannel.set('hid');
      this.camera.attachHidListener(p => this.platform.processInput('hid', p.normalizedValue, { decodeDurationMs: p.durationMs }));
      this.stageMessage.set('HID Klavye-Wedge okuyucu dinleniyor.');
    } else { this.camera.detachHidListener(); this.stageMessage.set(null); }
  }

  submitManualInput(): void {
    const value = this.manualInput().trim();
    if (!value) return;
    this.stageMessage.set(null);
    const mode = this.manualMode();
    if (mode === 'label') this.platform.analyzeLabelText(value, 'label');
    else this.platform.processInput(mode === 'qr' ? 'qr' : this.selectedChannel() === 'ocr' ? 'ocr' : 'manual', value, mode === 'qr' ? { format: 'QR_CODE' } : {});
    this.manualInput.set('');
  }

  ngOnDestroy(): void {
    if (this.focusTimer) clearTimeout(this.focusTimer);
    if (this.flashTimer) clearTimeout(this.flashTimer);
    this.orchestrator.stopLiveObserver(); this.camera.stop(CAMERA_OWNER_ID); this.camera.detachHidListener();
  }
}
