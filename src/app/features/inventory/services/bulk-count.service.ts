import { Injectable, inject, signal } from '@angular/core';
import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import { StockReceiptCommandService } from '../../../core/database/stock-receipt-command.service';
import type { StockLifecycleLineInput } from '../../../core/domain/stock-lifecycle-command.types';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import {
  buildBulkCountCommitPayload,
  parseBulkCountWorkbookWithReview,
  type BulkCountIssueRow,
  type BulkCountPreviewRow
} from '../logic/bulk-count-ops.utils';

@Injectable({ providedIn: 'root' })
export class BulkCountService {
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);
  private readonly receiptCommands = inject(StockReceiptCommandService);

  readonly isBulkCountModalOpen = signal<boolean>(false);
  readonly bulkCountStep = signal<'upload' | 'review' | 'result'>('upload');
  readonly bulkCountPreview = signal<BulkCountPreviewRow[]>([]);
  readonly bulkCountReviewRows = signal<BulkCountIssueRow[]>([]);
  readonly bulkCountRejectedRows = signal<BulkCountIssueRow[]>([]);

  openBulkCountModal(): void {
    this.isBulkCountModalOpen.set(true);
    this.bulkCountStep.set('upload');
    this.bulkCountPreview.set([]);
    this.bulkCountReviewRows.set([]);
    this.bulkCountRejectedRows.set([]);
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
      const review = parseBulkCountWorkbookWithReview(new Uint8Array(result), code =>
        this.store.getStockBalance(code)
      );
      this.bulkCountPreview.set(review.readyRows);
      this.bulkCountReviewRows.set(review.reviewRows);
      this.bulkCountRejectedRows.set(review.rejectedRows);
      this.bulkCountStep.set('review');
    };
    reader.readAsArrayBuffer(file);
  }

  async processBulkCount(): Promise<void> {
    const items = this.bulkCountPreview();
    if (items.length === 0) return;

    const cards = this.store.stokKartlari();
    const { report } = buildBulkCountCommitPayload(items, cards, this.ui.todayIsoDate);
    const lines: StockLifecycleLineInput[] = [];
    for (const item of items) {
      const st = cards.find(s => s.productCode === item.productCode);
      if (!st || item.newQty === item.oldQty) continue;
      lines.push({
        partId: st.id,
        productCode: st.productCode,
        quantity: Math.abs(item.newQty - item.oldQty),
        countedQty: item.newQty,
        unit: st.unit || 'Adet',
        warehouseId: 'wh_main',
        locationId: 'loc_wh1_a1',
        notes: `Toplu sayım farkı işlendi. Eski: ${item.oldQty}, Yeni: ${item.newQty}`
      });
    }
    if (lines.length === 0) {
      this.bulkCountStep.set('result');
      return;
    }

    const receiptId = `rcpt_adj_${Date.now()}`;
    const extraOps: AtomicWriteOperation[] = report
      ? [{ colName: 'stokSayimRaporlar', id: report.id, data: report as unknown as Record<string, unknown> }]
      : [];
    await this.receiptCommands.executeLifecycle({
      kind: 'ADJUST',
      receiptId,
      receiptPrefix: 'STK-SYM',
      idempotencyKey: `bulk_count:${this.ui.todayIsoDate}:${receiptId}`,
      description: `Toplu Sayım (${lines.length} kalem)`,
      lines,
      extraOps
    });

    this.bulkCountStep.set('result');
  }
}
