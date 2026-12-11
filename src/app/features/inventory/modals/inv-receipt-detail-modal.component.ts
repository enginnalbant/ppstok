import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { getMovementTypeTone } from '../engines/inventory-view-helpers.utils';
import { InventoryDashboardService } from '../services/inventory-dashboard.service';
import { StockMovementsService } from '../services/stock-movements.service';

@Component({
  selector: 'app-inv-receipt-detail-modal',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './inv-receipt-detail-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvReceiptDetailModalComponent {
  readonly movements = inject(StockMovementsService);
  readonly dash = inject(InventoryDashboardService);

  tone(type: Parameters<typeof getMovementTypeTone>[0]) {
    return getMovementTypeTone(type);
  }

  inspectProduct(partId: string, productCode: string): void {
    const part = this.dash.store.stokKartlari().find(p => p.id === partId || p.productCode === productCode);
    this.movements.closeReceiptDetail();
    if (part) this.dash.openInspect(part.id);
  }
}
