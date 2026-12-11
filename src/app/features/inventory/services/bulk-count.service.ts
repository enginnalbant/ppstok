import { Injectable, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import {
  buildBulkCountCommitPayload,
  parseBulkCountWorkbook,
  type BulkCountPreviewRow
} from '../logic/bulk-count-ops.utils';

@Injectable({ providedIn: 'root' })
export class BulkCountService {
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);

  readonly isBulkCountModalOpen = signal<boolean>(false);
  readonly bulkCountStep = signal<'upload' | 'review' | 'result'>('upload');
  readonly bulkCountPreview = signal<BulkCountPreviewRow[]>([]);

  openBulkCountModal(): void {
    this.isBulkCountModalOpen.set(true);
    this.bulkCountStep.set('upload');
    this.bulkCountPreview.set([]);
  }

  closeBulkCountModal(): void {
    this.isBulkCountModalOpen.set(false);
  }

  onBulkCountFileSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = e => {
      const result = e.target?.result;
      if (!(result instanceof ArrayBuffer)) return;
      const previewRows = parseBulkCountWorkbook(new Uint8Array(result), code =>
        this.store.getStockBalance(code)
      );
      this.bulkCountPreview.set(previewRows);
      this.bulkCountStep.set('review');
    };
    reader.readAsArrayBuffer(file);
  }

  async processBulkCount(): Promise<void> {
    const items = this.bulkCountPreview();
    if (items.length === 0) return;

    const { updatedStocks, movements, report } = buildBulkCountCommitPayload(
      items,
      this.store.stokKartlari(),
      this.ui.todayIsoDate
    );

    if (updatedStocks.length > 0) {
      await this.store.db.saveStoklar(updatedStocks);
    }
    if (movements.length > 0) {
      await this.store.db.saveStokHareketleri(movements);
    }
    if (report) {
      await this.store.db.saveStokSayimRapor(report);
    }

    this.bulkCountStep.set('result');
  }
}
