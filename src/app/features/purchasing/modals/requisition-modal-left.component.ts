import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { AppStoreService } from '../../../core/state/app-store.service';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-requisition-modal-left',
  imports: [MatIconModule],
  templateUrl: './requisition-modal-left.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'w-full md:w-1/2 flex flex-col border-r border-zinc-100 bg-zinc-50/30' }
})
export class RequisitionModalLeftComponent implements OnDestroy {
  private readonly store = inject(AppStoreService);
  readonly reqs = inject(RequisitionsService);
  private readonly readerVideo = viewChild<ElementRef<HTMLVideoElement>>('readerVideo');

  readonly isScannerVisible = signal<boolean>(false);
  readonly scannerError = signal<string>('');
  private controls: IScannerControls | null = null;

  startScanner(): void {
    this.stopScanner();
    this.scannerError.set('');
    this.isScannerVisible.set(true);
    setTimeout(() => void this.initCamera(), 50);
  }

  private async initCamera(): Promise<void> {
    const videoEl = this.readerVideo()?.nativeElement;
    if (!videoEl || !navigator.mediaDevices?.getUserMedia) {
      this.scannerError.set('Tarayıcı kamera erişimi desteklenmiyor.');
      return;
    }
    try {
      const reader = new BrowserMultiFormatReader();
      this.controls = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } },
        videoEl,
        result => {
          const decodedText = result?.getText().trim();
          if (decodedText) this.onScanSuccess(decodedText);
        }
      );
    } catch {
      this.scannerError.set('Kamera başlatılamadı veya izin verilmedi.');
      this.releaseStream();
    }
  }

  stopScanner(): void {
    this.releaseStream();
    this.isScannerVisible.set(false);
    this.scannerError.set('');
  }

  private releaseStream(): void {
    try { this.controls?.stop(); } catch { /* ignore teardown */ }
    this.controls = null;
    const videoEl = this.readerVideo()?.nativeElement;
    const stream = videoEl?.srcObject as MediaStream | null;
    stream?.getTracks().forEach(t => t.stop());
    if (videoEl) videoEl.srcObject = null;
  }

  private onScanSuccess(decodedText: string): void {
    const stock = this.store.stokKartlari().find(s => s.barcode === decodedText || s.productCode === decodedText);
    if (stock) {
      this.reqs.selectStockForRequisition(stock);
      this.stopScanner();
    } else {
      this.reqs.requisitionForm.patchValue({ productName: decodedText });
    }
  }

  ngOnDestroy(): void {
    this.stopScanner();
  }
}
