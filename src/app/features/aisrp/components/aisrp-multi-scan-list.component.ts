import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  AisrpCameraService, AisrpPlatformService, AisrpQuickStockService, AisrpVisualOrchestratorService,
} from '../../../core/aisrp/aisrp.barrel';
import type { DuplicatePolicy } from '../../../models';

@Component({
  selector: 'app-aisrp-multi-scan-list',
  imports: [MatIconModule],
  templateUrl: './aisrp-multi-scan-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AisrpMultiScanListComponent {
  readonly platform = inject(AisrpPlatformService);
  readonly orchestrator = inject(AisrpVisualOrchestratorService);
  readonly camera = inject(AisrpCameraService);
  private readonly quickStock = inject(AisrpQuickStockService);

  readonly inModal = input(false);
  readonly closeModal = output<void>();

  readonly searchQuery = signal('');
  readonly statusFilter = signal<'all' | 'verified' | 'unresolved'>('all');
  readonly busyId = signal<string | null>(null);
  readonly isBatchSaving = signal(false);
  readonly confirmClear = signal(false);
  readonly actionFeedback = signal<{ ok: boolean; text: string } | null>(null);

  readonly lastSpeedMs = computed(() => this.orchestrator.lastObservation()?.durationMs ?? this.camera.lastInitDurationMs());
  readonly visible = computed(() => true);

  readonly allRows = computed(() =>
    [...this.platform.session().items]
      .sort((a, b) => (Date.parse(b.scannedAt) || 0) - (Date.parse(a.scannedAt) || 0))
      .map(item => {
        const live = item.productId ? this.quickStock.getLiveProduct(item.productId) : null;
        const summary = item.productId ? this.quickStock.getProductInventorySummary(item.productId) : null;
        return {
          item, live,
          isVerified: Boolean(item.productId && live),
          barcode: live?.barcode,
          image: live?.image,
          totalStock: summary?.totalStock ?? 0,
          availableStock: summary?.availableStock ?? 0,
          isCritical: summary?.isCritical ?? false,
        };
      })
  );

  readonly filteredRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const flt = this.statusFilter();
    return this.allRows().filter(r => {
      if (flt === 'verified' && !r.isVerified) return false;
      if (flt === 'unresolved' && r.isVerified) return false;
      if (!q) return true;
      return r.item.productCode.toLowerCase().includes(q)
        || r.item.productName.toLowerCase().includes(q)
        || Boolean(r.barcode?.toLowerCase().includes(q));
    });
  });

  readonly stats = computed(() => {
    const rows = this.allRows();
    const verified = rows.filter(r => r.isVerified);
    return {
      uniqueCount: rows.length,
      verifiedCount: verified.length,
      unresolvedCount: rows.length - verified.length,
      totalScannedQty: rows.reduce((sum, r) => sum + (Number(r.item.quantity) || 0), 0),
    };
  });

  setPolicy(policy: DuplicatePolicy): void { this.platform.setDuplicatePolicy(policy); }
  stepSessionQty(itemId: string, curQty: number, delta: number): void { this.platform.updateItemQty(itemId, curQty + delta); }
  removeRow(itemId: string): void { this.platform.removeItem(itemId); }
  undoLast(): void { this.platform.undoLast(); this.actionFeedback.set({ ok: true, text: 'Son tarama geri alındı.' }); }
  openDetails(productId: string | undefined): void { if (productId) this.orchestrator.openProductPopup(productId); }

  clearCollection(): void {
    if (!this.confirmClear()) { this.confirmClear.set(true); return; }
    this.confirmClear.set(false); this.actionFeedback.set(null); this.platform.clearSession();
  }

  async quickRowOp(productId: string | undefined, type: 'Giriş' | 'Çıkış', qty = 1): Promise<void> {
    if (!productId || this.busyId()) return;
    this.busyId.set(productId);
    try {
      const res = await this.quickStock.executeQuickMovement(productId, type, qty, 'Çoklu liste hızlı işlem');
      this.actionFeedback.set({ ok: res.ok, text: res.message });
    } finally { this.busyId.set(null); }
  }

  async commitBatchOperation(type: 'Giriş' | 'Çıkış'): Promise<void> {
    if (this.isBatchSaving()) return;
    const rows = this.allRows();
    if (rows.length === 0) return;
    if (rows.some(r => !r.isVerified)) {
      this.actionFeedback.set({ ok: false, text: 'Doğrulanmamış satırlar var — toplu fiş öncesi çözün veya listeden kaldırın.' });
      return;
    }
    this.isBatchSaving.set(true); this.actionFeedback.set(null);
    try {
      const drafts = rows.map(r => ({ partId: r.item.productId!, quantity: Math.max(1, Number(r.item.quantity) || 1) }));
      const res = await this.quickStock.executeAtomicReceipt(drafts, type, `AISRP Çoklu Tarama Toplu ${type}`);
      this.actionFeedback.set({ ok: res.ok, text: res.message });
      if (res.ok) this.platform.clearSession();
    } finally { this.isBatchSaving.set(false); }
  }
}
