import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, OnDestroy, Output, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import type { StokKarti } from '../../../models';
import { createInitialDuplicateState, evaluateDuplicate } from '../engines/duplicate-scan-guard.utils';
import { OCR_FALLBACK_NOTICE_TR, resolveLiveDecodedBarcode } from '../engines/wizard-live-scan.utils';
import { InventoryEngineService } from '../services/inventory-engine.service';
import { StockMovementWizardService, type MissingScanDraft } from '../services/stock-movement-wizard.service';
import { WizardCandidatePanelComponent } from './wizard-candidate-panel.component';
import { WizardDuplicateBannerComponent, type DuplicateBannerState } from './wizard-duplicate-banner.component';
import { WizardScannerSettingsPopoverComponent } from './wizard-scanner-settings-popover.component';

@Component({
  selector: 'app-wizard-barcode-scanner',
  imports: [FormsModule, MatIconModule, WizardScannerSettingsPopoverComponent, WizardDuplicateBannerComponent, WizardCandidatePanelComponent],
  templateUrl: './wizard-barcode-scanner.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WizardBarcodeScannerComponent implements OnDestroy {
  private readonly store = inject(AppStoreService);
  private readonly engine = inject(InventoryEngineService);
  readonly wizard = inject(StockMovementWizardService);
  readonly scanner = this.wizard.scanner;
  readonly recognition = this.wizard.recognition;

  @Output() readonly switchToSearch = new EventEmitter<void>();
  @ViewChild('scannerVideo') scannerVideo?: ElementRef<HTMLVideoElement>;

  readonly manualBarcode = signal<string>('');
  readonly savingNewCard = signal<boolean>(false);
  readonly flashState = signal<'none' | 'success' | 'duplicate'>('none');
  readonly duplicateAlert = signal<DuplicateBannerState | null>(null);
  private duplicateState = createInitialDuplicateState();
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private warnTimer: ReturnType<typeof setTimeout> | null = null;

  readonly stockLoadWarning = computed<string | null>(() => {
    if (this.store.collectionErrors()['stoklar']) return 'Stok listesi yüklenemedi — tarama eşleştirmesi yapılamaz.';
    if (this.store.stokKartlari().length === 0) return 'Stok listesi boş veya henüz yüklenmedi — tarama eşleştirmesi yapılamaz.';
    return null;
  });

  async startCamera(): Promise<void> {
    const videoEl = this.scannerVideo?.nativeElement;
    if (!videoEl) return;
    this.scanner.cooldownMs.set(0);
    await this.scanner.start(videoEl, code => this.onLiveBarcodeDecoded(code));
  }

  private triggerFlash(kind: 'success' | 'duplicate'): void {
    if (this.flashTimer) clearTimeout(this.flashTimer);
    this.flashState.set(kind);
    this.flashTimer = setTimeout(() => { this.flashState.set('none'); this.flashTimer = null; }, 450);
  }

  private async onLiveBarcodeDecoded(barcode: string): Promise<void> {
    const evalRes = evaluateDuplicate(this.duplicateState, barcode, Date.now(), this.engine.settings());
    this.duplicateState = evalRes.nextState;
    if (evalRes.action === 'ignore') return;
    if (evalRes.action === 'warn' || evalRes.action === 'confirm') {
      const part = this.scanner.resolveProduct(evalRes.code, this.store.stokKartlari(), this.engine.settings().barcodePrefix);
      const itemName = part ? `${part.productCode} — ${part.productName}` : evalRes.code;
      this.triggerFlash('duplicate');
      if (this.warnTimer) clearTimeout(this.warnTimer);
      this.duplicateAlert.set({ mode: evalRes.action, code: evalRes.code, itemName, repeatCount: evalRes.repeatCount });
      if (evalRes.action === 'warn') {
        this.warnTimer = setTimeout(() => { this.duplicateAlert.set(null); this.warnTimer = null; }, 2500);
      }
      return;
    }

    this.duplicateAlert.set(null);
    await this.processDecodedBarcode(evalRes.code);
  }

  private async processDecodedBarcode(barcode: string): Promise<void> {
    const outcome = await resolveLiveDecodedBarcode(barcode, {
      hasDirectMatch: raw => this.wizard.hasDirectLabelMatch(raw),
      captureLabel: known => this.scanner.captureAndReadLabel(known),
      onLabelReading: reading => this.wizard.handleLabelReading(reading),
      onBarcodeFallback: raw => this.wizard.handleScannedCode(raw),
      onOcrFallbackNotice: msg => this.wizard.appendScanNotice(msg)
    });
    if (outcome === 'fallback' && this.scanner.lastOcrFailed()) {
      this.wizard.appendScanNotice(OCR_FALLBACK_NOTICE_TR);
    }
    if (this.wizard.scanFeedback()?.kind === 'success') this.triggerFlash('success');
  }

  async confirmDuplicateRepeat(): Promise<void> {
    const cur = this.duplicateAlert();
    if (!cur) return;
    this.duplicateAlert.set(null);
    this.duplicateState = { lastCode: cur.code, lastAcceptedAtMs: Date.now(), repeatCount: 0 };
    await this.processDecodedBarcode(cur.code);
  }

  dismissDuplicateAlert(): void { this.duplicateAlert.set(null); }

  async captureLabelNow(): Promise<void> {
    const reading = await this.scanner.captureAndReadLabel();
    if (!reading) return;
    this.wizard.handleLabelReading({ productCodeText: reading.productCodeZoneText, ocrText: reading.ocrText, barcodeValue: reading.barcodeValue });
    if (this.wizard.scanFeedback()?.kind === 'success') this.triggerFlash('success');
  }

  async onLabelPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      const reading = await this.scanner.readLabelImageFile(file);
      this.wizard.handleLabelReading({ productCodeText: reading.productCodeZoneText, ocrText: reading.ocrText, barcodeValue: reading.barcodeValue });
      if (this.wizard.scanFeedback()?.kind === 'success') this.triggerFlash('success');
    } finally {
      if (input) input.value = '';
    }
  }

  stopCamera(): void { this.scanner.stop(); }

  async onDeviceChange(deviceId: string): Promise<void> {
    await this.scanner.switchCamera(deviceId, code => this.onLiveBarcodeDecoded(code));
  }

  submitManualBarcode(): void {
    const code = this.manualBarcode().trim();
    if (!code) return;
    this.wizard.handleScannedCode(code);
    if (this.wizard.scanFeedback()?.kind === 'success') this.triggerFlash('success');
    this.manualBarcode.set('');
  }

  updateMissingDraft(patch: Partial<MissingScanDraft>): void {
    const cur = this.wizard.pendingMissingScan();
    if (cur) this.wizard.pendingMissingScan.set({ ...cur, ...patch });
  }

  onCandidateSelected(ev: { part: StokKarti; learnAlias: boolean }): void {
    this.wizard.confirmRecognizedCandidate(ev.part, ev.learnAlias);
    this.triggerFlash('success');
  }

  async confirmAddMissing(): Promise<void> {
    const draft = this.wizard.pendingMissingScan();
    if (!draft || this.savingNewCard()) return;
    this.savingNewCard.set(true);
    try {
      const ok = await this.wizard.confirmAddMissingScannedPart(draft);
      if (ok) this.triggerFlash('success');
    } finally { this.savingNewCard.set(false); }
  }

  ngOnDestroy(): void {
    if (this.flashTimer) clearTimeout(this.flashTimer);
    if (this.warnTimer) clearTimeout(this.warnTimer);
    this.scanner.cooldownMs.set(1500);
    this.scanner.stop();
  }
}
