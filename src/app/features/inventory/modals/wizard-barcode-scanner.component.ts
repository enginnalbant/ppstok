import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, OnDestroy, Output, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { StockMovementWizardService, type MissingScanDraft } from '../services/stock-movement-wizard.service';

@Component({
  selector: 'app-wizard-barcode-scanner',
  imports: [FormsModule, MatIconModule],
  templateUrl: './wizard-barcode-scanner.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WizardBarcodeScannerComponent implements OnDestroy {
  readonly wizard = inject(StockMovementWizardService);
  readonly scanner = this.wizard.scanner;

  @Output() readonly switchToSearch = new EventEmitter<void>();
  @ViewChild('scannerVideo') scannerVideo?: ElementRef<HTMLVideoElement>;

  readonly manualBarcode = signal<string>('');
  readonly savingNewCard = signal<boolean>(false);

  async startCamera(): Promise<void> {
    const videoEl = this.scannerVideo?.nativeElement;
    if (!videoEl) return;
    await this.scanner.start(videoEl, code => void this.onLiveBarcodeDecoded(code));
  }

  private async onLiveBarcodeDecoded(barcode: string): Promise<void> {
    if (this.wizard.isDirectProductCodeMatch(barcode)) {
      this.wizard.handleLabelReading({ productCodeText: barcode, barcodeValue: barcode });
      return;
    }
    const frameRead = await this.scanner.captureAndReadLabel(barcode);
    if (frameRead) {
      this.wizard.handleLabelReading({
        productCodeText: frameRead.productCodeZoneText,
        ocrText: frameRead.ocrText,
        barcodeValue: frameRead.barcodeValue || barcode
      });
    } else {
      this.wizard.handleScannedCode(barcode);
    }
  }

  async captureLabelNow(): Promise<void> {
    const reading = await this.scanner.captureAndReadLabel();
    if (!reading) return;
    this.wizard.handleLabelReading({
      productCodeText: reading.productCodeZoneText,
      ocrText: reading.ocrText,
      barcodeValue: reading.barcodeValue
    });
  }

  async onLabelPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      const reading = await this.scanner.readLabelImageFile(file);
      this.wizard.handleLabelReading({
        productCodeText: reading.productCodeZoneText,
        ocrText: reading.ocrText,
        barcodeValue: reading.barcodeValue
      });
    } finally {
      if (input) input.value = '';
    }
  }

  stopCamera(): void {
    this.scanner.stop();
  }

  async onDeviceChange(deviceId: string): Promise<void> {
    await this.scanner.switchCamera(deviceId, code => void this.onLiveBarcodeDecoded(code));
  }

  submitManualBarcode(): void {
    const code = this.manualBarcode().trim();
    if (!code) return;
    this.wizard.handleScannedCode(code);
    this.manualBarcode.set('');
  }

  updateMissingDraft(patch: Partial<MissingScanDraft>): void {
    const cur = this.wizard.pendingMissingScan();
    if (cur) this.wizard.pendingMissingScan.set({ ...cur, ...patch });
  }

  async confirmAddMissing(): Promise<void> {
    const draft = this.wizard.pendingMissingScan();
    if (!draft || this.savingNewCard()) return;
    this.savingNewCard.set(true);
    try {
      await this.wizard.confirmAddMissingScannedPart(draft);
    } finally {
      this.savingNewCard.set(false);
    }
  }

  ngOnDestroy(): void {
    this.scanner.stop();
  }
}
