import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpCameraService } from '../../../core/aisrp/aisrp.barrel';
import { AppStoreService } from '../../../core/state/app-store.service';
import { RequisitionsService } from '../services/requisitions.service';

const CAMERA_OWNER_ID = 'purchasing-requisition-modal';

@Component({
  selector: 'app-requisition-modal-left',
  imports: [MatIconModule],
  templateUrl: './requisition-modal-left.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'w-full md:w-1/2 flex flex-col border-r border-zinc-100 bg-zinc-50/30' }
})
export class RequisitionModalLeftComponent implements OnDestroy {
  private readonly store = inject(AppStoreService);
  private readonly camera = inject(AisrpCameraService);
  readonly reqs = inject(RequisitionsService);
  private readonly readerVideo = viewChild<ElementRef<HTMLVideoElement>>('readerVideo');

  readonly isScannerVisible = signal<boolean>(false);
  readonly scannerError = signal<string>('');

  startScanner(): void {
    this.stopScanner();
    this.scannerError.set('');
    this.isScannerVisible.set(true);
    setTimeout(() => void this.initCamera(), 50);
  }

  private async initCamera(): Promise<void> {
    const videoEl = this.readerVideo()?.nativeElement;
    if (!videoEl) {
      this.scannerError.set('Kamera görüntü alanı hazırlanamadı.');
      return;
    }
    const started = await this.camera.start(CAMERA_OWNER_ID, videoEl, ev => {
      const decodedText = ev.rawValue.trim();
      if (decodedText) this.onScanSuccess(decodedText);
    });
    if (!started) {
      this.scannerError.set(this.camera.errorMessage() || 'Kamera başlatılamadı veya izin verilmedi.');
    }
  }

  stopScanner(): void {
    this.camera.stop(CAMERA_OWNER_ID);
    this.isScannerVisible.set(false);
    this.scannerError.set('');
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
