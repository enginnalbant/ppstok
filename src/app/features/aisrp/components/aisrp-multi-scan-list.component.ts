import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  AisrpPlatformService,
  AisrpQuickStockService,
  AisrpVisualOrchestratorService,
  type MultiScannedStockItem,
} from '../../../core/aisrp/aisrp.barrel';

@Component({
  selector: 'app-aisrp-multi-scan-list',
  imports: [MatIconModule],
  templateUrl: './aisrp-multi-scan-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AisrpMultiScanListComponent {
  readonly platform = inject(AisrpPlatformService);
  readonly orchestrator = inject(AisrpVisualOrchestratorService);
  private readonly quickStock = inject(AisrpQuickStockService);

  readonly busyProductId = signal<string | null>(null);
  readonly actionFeedback = signal<{ ok: boolean; text: string } | null>(null);

  readonly visible = computed(() =>
    this.platform.session().mode === 'sequential' || this.orchestrator.multiScannedItems().length > 0
  );

  readonly enrichedItems = computed(() =>
    this.orchestrator.multiScannedItems().map(item => {
      const live = this.quickStock.getLiveProduct(item.productId);
      const currentQty = live ? Number(live.initialQty) || 0 : 0;
      const safetyStock = live ? Number(live.safetyStock) || 0 : 0;
      return {
        ...item,
        productName: live?.productName ?? item.productName,
        barcode: live?.barcode ?? item.barcode,
        image: live?.image ?? item.image,
        currentQty,
        isCritical: currentQty <= safetyStock,
      };
    })
  );

  stageLabel(stage: MultiScannedStockItem['matchedStage']): string {
    return stage === 'barcode' ? 'Barkod' : stage === 'code' ? 'Stok Kodu' : stage === 'name' ? 'Ürün Adı' : 'Manuel';
  }

  async quickAdjust(productId: string, type: 'Giriş' | 'Çıkış', qty = 1): Promise<void> {
    if (this.busyProductId()) return;
    this.busyProductId.set(productId);
    try {
      const res = await this.quickStock.executeQuickMovement(productId, type, qty, 'Çoklu okuma hızlı işlem');
      this.actionFeedback.set({ ok: res.ok, text: res.message });
    } finally { this.busyProductId.set(null); }
  }

  openDetails(productId: string): void {
    this.orchestrator.openProductPopup(productId);
  }

  removeItem(productId: string): void {
    this.orchestrator.removeMultiScannedItem(productId);
  }

  clearAll(): void {
    this.actionFeedback.set(null);
    this.orchestrator.clearMultiScannedItems();
  }
}
