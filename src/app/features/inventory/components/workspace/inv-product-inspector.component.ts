import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../../core/state/app-ui.service';
import { encodeShortBarcode, generateBarcodeSvgBars } from '../../engines/barcode-engine.utils';
import { getStockHealthMeta } from '../../engines/inventory-view-helpers.utils';
import { InventoryCatalogService } from '../../services/inventory-catalog.service';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryEngineService } from '../../services/inventory-engine.service';
import { InventoryService } from '../../services/inventory.service';
import { StockMovementsService } from '../../services/stock-movements.service';
import type { WizardMovementChoice } from '../../engines/stock-receipt-eval.utils';

@Component({
  selector: 'app-inv-product-inspector',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './inv-product-inspector.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvProductInspectorComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly engine = inject(InventoryEngineService);
  readonly inv = inject(InventoryService);
  readonly catalog = inject(InventoryCatalogService);
  readonly movements = inject(StockMovementsService);
  private readonly ui = inject(AppUiService);

  readonly healthMeta = computed(() => {
    const model = this.dash.inspectedModel();
    return model ? getStockHealthMeta(model.summary.health) : null;
  });

  readonly flowStats = computed(() => {
    const code = this.dash.inspectedModel()?.part.productCode;
    return code ? (this.dash.productMovementStatsMap().get(code) ?? { incomingQty: 0, outgoingQty: 0, movementCount: 0 }) : { incomingQty: 0, outgoingQty: 0, movementCount: 0 };
  });

  readonly barcodeText = computed(() => {
    const model = this.dash.inspectedModel();
    if (!model) return '';
    return model.part.barcode || encodeShortBarcode(this.engine.settings().barcodePrefix, 'PA', model.part.productCode);
  });

  readonly barcodeSvg = computed(() => generateBarcodeSvgBars(this.barcodeText()));

  openMovements(code: string): void {
    this.dash.closeInspect();
    this.ui.activeTab.set('stoklar');
    this.dash.drillToView('movements', code);
  }

  startMovement(type: WizardMovementChoice): void {
    const part = this.dash.inspectedModel()?.part;
    this.dash.closeInspect();
    this.movements.openStokHareketiModal(type, part);
  }

  openReceipt(fisNo: string): void {
    this.movements.openReceiptByNumber(fisNo);
  }

  openEdit(): void {
    const part = this.dash.inspectedModel()?.part;
    if (!part) return;
    this.inv.openEditStokModal(part);
  }

  toggleArchive(): void {
    const part = this.dash.inspectedModel()?.part;
    if (!part) return;
    void this.catalog.archiveOrDeletePart(part, 'archive');
  }
}
