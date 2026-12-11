import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { getItemNetPayable } from '../../../core/domain/order-math.utils';
import {
  getCleanOrderNotes,
  getOrderTotalNetPayable,
  getOrderTotalTevkifat,
  getOrderTotalVat,
  getOrderTotalWithoutVat
} from '../../../core/domain/order-summary.utils';
import { generateOrderDetailPdf } from '../../../core/pdf/order-detail-pdf.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { PrintFasonComponent } from './print-fason.component';
import { PrintMutabakatComponent } from './print-mutabakat.component';
import { PrintSiparisComponent } from './print-siparis.component';

@Component({
  selector: 'app-print-preview-modal',
  imports: [MatIconModule, PrintSiparisComponent, PrintFasonComponent, PrintMutabakatComponent],
  templateUrl: './print-preview-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PrintPreviewModalComponent {
  readonly ui = inject(AppUiService);
  readonly store = inject(AppStoreService);

  async downloadPdfReport(): Promise<void> {
    const type = this.ui.activePrintType();
    const data = this.ui.activePrintData();
    if (!type || !data) return;

    if (type === 'siparis') {
      const order = data.order;
      await generateOrderDetailPdf({
        type: 'siparis',
        data: {
          order,
          cariName: data.cariName ?? this.store.getCariName(order.cariId),
          cari: data.cari,
          getItemTotalWithVat: getItemNetPayable,
          grossTotal: getOrderTotalWithoutVat(order),
          vatTotal: getOrderTotalVat(order),
          tevkifatTotal: getOrderTotalTevkifat(order),
          netTotal: getOrderTotalNetPayable(order),
          cleanNotes: getCleanOrderNotes(order.notes)
        }
      });
      return;
    }

    await generateOrderDetailPdf({ type, data } as any);
  }
}
