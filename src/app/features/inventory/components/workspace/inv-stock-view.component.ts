import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { InventoryOperationType } from '../../../../models';
import { filterStockSummaries, type StockQuickFilter } from '../../engines/inventory-ops-view.utils';
import { getStockHealthMeta } from '../../engines/inventory-view-helpers.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryEngineService } from '../../services/inventory-engine.service';
import { InvBarcodePanelComponent } from './inv-barcode-panel.component';
import { InvStockTopComponent } from './inv-stock-top.component';

interface OpTabItem {
  value: InventoryOperationType;
  label: string;
}

@Component({
  selector: 'app-inv-stock-view',
  imports: [DecimalPipe, FormsModule, MatIconModule, InvStockTopComponent, InvBarcodePanelComponent],
  templateUrl: './inv-stock-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvStockViewComponent {
  readonly engine = inject(InventoryEngineService);
  readonly dash = inject(InventoryDashboardService);

  readonly opTabs: OpTabItem[] = [
    { value: 'RECEIVE', label: 'Giriş' },
    { value: 'ISSUE', label: 'Çıkış' },
    { value: 'TRANSFER', label: 'Transfer' },
    { value: 'ADJUST', label: 'Düzeltme' },
    { value: 'RECONCILE', label: 'Sayım' },
    { value: 'RESERVE', label: 'Rezerve' },
    { value: 'RELEASE_RESERVE', label: 'Çöz' }
  ];

  readonly opType = signal<InventoryOperationType>('RECEIVE');
  readonly selectedPartId = signal<string>('');
  readonly quantity = signal<number>(10);
  readonly sourceLocationId = signal<string>('loc_wh1_a1');
  readonly destLocationId = signal<string>('loc_wh1_b1');
  readonly documentRef = signal<string>('');
  readonly reason = signal<string>('');

  readonly selectedBarcodeCode = signal<string>('');
  readonly quickFilter = signal<StockQuickFilter>('all');
  readonly visibleLimit = signal<number>(50);

  readonly filteredSummaries = computed(() =>
    filterStockSummaries(this.dash.partSummaries(), this.dash.unifiedSearchQuery(), this.quickFilter())
  );

  readonly pagedSummaries = computed(() => this.filteredSummaries().slice(0, this.visibleLimit()));

  readonly selectedSummary = computed(() => {
    const id = this.selectedPartId();
    return id ? this.dash.partSummaries().find(s => s.partId === id) || null : null;
  });

  readonly previewCode = computed(() =>
    this.selectedBarcodeCode() || this.selectedSummary()?.productCode || this.dash.partSummaries()[0]?.productCode || 'ST-101'
  );

  healthMeta(h: 'out' | 'critical' | 'warning' | 'healthy' | 'excess') {
    return getStockHealthMeta(h);
  }

  showMore(): void {
    this.visibleLimit.update(n => n + 50);
  }

  onPartChange(partId: string): void {
    this.selectedPartId.set(partId);
    const found = this.dash.partSummaries().find(s => s.partId === partId);
    if (found) this.selectedBarcodeCode.set(found.productCode);
  }

  onScannedPart(evt: { partId: string; code: string }): void {
    this.selectedPartId.set(evt.partId);
    this.selectedBarcodeCode.set(evt.code);
  }

  async submitTransaction(): Promise<void> {
    const partId = this.selectedPartId();
    if (!partId) {
      this.engine.notify('error', 'Lütfen işlem yapılacak bir ürün seçin.');
      return;
    }
    const res = await this.engine.executeStockOperation({
      operationType: this.opType(),
      partId,
      quantity: this.quantity(),
      sourceLocationId: this.opType() === 'TRANSFER' || this.opType() === 'ISSUE' ? this.sourceLocationId() : null,
      destinationLocationId: this.opType() === 'ISSUE' ? this.sourceLocationId() : this.destLocationId(),
      documentRef: this.documentRef().trim() || undefined,
      reason: this.reason().trim() || undefined
    });
    if (res.ok) {
      this.reason.set('');
      this.documentRef.set('');
    }
  }

  selectForAction(partId: string, code: string, op: InventoryOperationType): void {
    this.selectedPartId.set(partId);
    this.selectedBarcodeCode.set(code);
    this.opType.set(op);
  }
}
