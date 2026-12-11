import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { InventoryDashboardService } from '../services/inventory-dashboard.service';
import { StockMovementWizardService } from '../services/stock-movement-wizard.service';
import { WizardBarcodeScannerComponent } from './wizard-barcode-scanner.component';
import { WizardMarkdownBatchComponent } from './wizard-markdown-batch.component';
import { WizardSelectedListComponent } from './wizard-selected-list.component';

@Component({
  selector: 'app-wizard-step-products',
  imports: [DecimalPipe, FormsModule, MatIconModule, WizardBarcodeScannerComponent, WizardMarkdownBatchComponent, WizardSelectedListComponent],
  templateUrl: './wizard-step-products.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WizardStepProductsComponent implements OnDestroy {
  readonly wizard = inject(StockMovementWizardService);
  readonly dash = inject(InventoryDashboardService);

  readonly queryInput = signal<string>('');
  readonly debouncedQuery = signal<string>('');
  readonly categoryFilter = signal<string>('all');
  readonly statusFilter = signal<'all' | 'in' | 'low' | 'out'>('all');
  readonly sortBy = signal<'name' | 'code' | 'stock'>('name');
  readonly showMarkdown = signal<boolean>(false);
  readonly catalogLimit = signal<number>(30);
  readonly activeIndex = signal<number>(0);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  readonly activeCatalog = computed(() => this.dash.activeParts());
  readonly categories = computed(() => Array.from(new Set(this.activeCatalog().map(p => p.category || 'Genel'))).sort((a, b) => a.localeCompare(b, 'tr')));
  readonly selectedMap = computed(() => new Map(this.wizard.selectedItems().map(i => [i.part.id, i.quantity])));

  readonly filteredProducts = computed(() => {
    const q = this.debouncedQuery().trim().toLowerCase();
    const cat = this.categoryFilter();
    const st = this.statusFilter();
    const sort = this.sortBy();
    const filtered = this.activeCatalog().filter(p => {
      if (cat !== 'all' && (p.category || 'Genel') !== cat) return false;
      const qty = p.initialQty || 0;
      const safety = p.safetyStock || 0;
      if (st === 'out' && qty > 0) return false;
      if (st === 'low' && (qty <= 0 || qty > safety)) return false;
      if (st === 'in' && qty <= 0) return false;
      if (!q) return true;
      return p.productName.toLowerCase().includes(q) || p.productCode.toLowerCase().includes(q)
        || (p.sku?.toLowerCase().includes(q) ?? false) || (p.barcode?.toLowerCase().includes(q) ?? false)
        || (p.category?.toLowerCase().includes(q) ?? false);
    });
    return [...filtered].sort((a, b) => {
      if (sort === 'code') return a.productCode.localeCompare(b.productCode, 'tr');
      if (sort === 'stock') return (b.initialQty || 0) - (a.initialQty || 0);
      return a.productName.localeCompare(b.productName, 'tr');
    });
  });

  readonly visibleProducts = computed(() => this.filteredProducts().slice(0, this.catalogLimit()));

  onQueryChange(value: string): void {
    this.queryInput.set(value);
    this.catalogLimit.set(30);
    this.activeIndex.set(0);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.debouncedQuery.set(value), 120);
  }

  clearQuery(): void {
    this.queryInput.set('');
    this.debouncedQuery.set('');
    this.activeIndex.set(0);
  }

  toggleScanner(): void {
    const next = this.wizard.selectionMethod() === 'scanner' ? 'manual' : 'scanner';
    this.wizard.setSelectionMethod(next);
  }

  toggleMarkdown(): void {
    if (this.wizard.selectionMethod() === 'scanner') this.wizard.setSelectionMethod('manual');
    this.showMarkdown.update(v => !v);
  }

  onSearchKeydown(ev: KeyboardEvent): void {
    const items = this.visibleProducts();
    if (ev.key === 'ArrowDown' && items.length > 0) {
      ev.preventDefault();
      this.activeIndex.update(i => (i + 1) % items.length);
    } else if (ev.key === 'ArrowUp' && items.length > 0) {
      ev.preventDefault();
      this.activeIndex.update(i => (i - 1 + items.length) % items.length);
    } else if (ev.key === 'Enter' && items.length > 0) {
      ev.preventDefault();
      const target = items[this.activeIndex()] || items[0];
      if (target) this.wizard.addOrIncrementProduct(target, 1);
    } else if (ev.key === 'Escape') {
      this.clearQuery();
    }
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }
}
