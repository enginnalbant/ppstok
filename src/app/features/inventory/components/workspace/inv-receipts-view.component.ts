import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { StokHareketiType } from '../../../../models';
import { computeDatePresetRange, type DatePreset } from '../../engines/inventory-ledger-view.utils';
import { buildReceiptsExportCsv } from '../../engines/inventory-ops-view.utils';
import { getMovementTypeTone } from '../../engines/inventory-view-helpers.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { StockMovementsService } from '../../services/stock-movements.service';
import { InvReceiptsTopComponent } from './inv-receipts-top.component';

@Component({
  selector: 'app-inv-receipts-view',
  imports: [DecimalPipe, FormsModule, MatIconModule, InvReceiptsTopComponent],
  templateUrl: './inv-receipts-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvReceiptsViewComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly movements = inject(StockMovementsService);

  readonly typeFilter = signal<string>('ALL');
  readonly dateFrom = signal<string>('');
  readonly dateTo = signal<string>('');
  readonly datePreset = signal<DatePreset>('all');
  readonly expandedReceiptId = signal<string | null>(null);

  readonly filteredReceipts = computed(() => {
    const q = this.dash.unifiedSearchQuery().trim().toLowerCase();
    const tf = this.typeFilter();
    const from = this.dateFrom();
    const to = this.dateTo();
    return this.movements.receiptsFeed().filter(r => {
      if (tf !== 'ALL' && r.movementType !== tf) return false;
      const d = r.transactionDate.slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (!q) return true;
      const hay = `${r.receiptNumber} ${r.description} ${r.lines.map(l => `${l.productCode} ${l.productName}`).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  });

  readonly hasActiveFilters = computed(() =>
    this.typeFilter() !== 'ALL' || Boolean(this.dateFrom()) || Boolean(this.dateTo())
  );

  tone(t: StokHareketiType) {
    return getMovementTypeTone(t);
  }

  toggleExpand(id: string): void {
    this.expandedReceiptId.update(curr => (curr === id ? null : id));
  }

  applyDatePreset(preset: DatePreset): void {
    this.datePreset.set(preset);
    const range = computeDatePresetRange(preset, new Date().toISOString().slice(0, 10));
    this.dateFrom.set(range.from);
    this.dateTo.set(range.to);
  }

  clearFilters(): void {
    this.typeFilter.set('ALL');
    this.datePreset.set('all');
    this.dateFrom.set('');
    this.dateTo.set('');
  }

  exportCsv(): void {
    const csv = buildReceiptsExportCsv(this.filteredReceipts());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stok-fisleri-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
