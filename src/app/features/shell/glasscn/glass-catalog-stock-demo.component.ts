import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GlassButtonComponent } from './glass-button.component';
import { GlassDataGridComponent } from './glass-data-grid.component';
import {
  GlassDataSummaryComponent,
  GlassFiltersBarComponent,
  GlassPaginationComponent,
  GlassStatusIndicatorComponent
} from './glass-data-views.component';
import { GlassDrawerComponent } from './glass-drawer.component';
import { GlassInputComponent } from './glass-input.component';
import { GlassBreadcrumbsComponent, GlassHeaderComponent } from './glass-navigation.component';
import { GlassBadgeComponent, GlassDividerComponent, GlassPanelComponent } from './glass-primitives.component';
import { GlassSelectComponent } from './glass-select.component';
import { GlassToastService } from './glass-toast.service';
import {
  DEMO_STOCK_BREADCRUMBS,
  DEMO_STOCK_CATEGORIES,
  DEMO_STOCK_COLUMNS,
  DEMO_STOCK_ROWS,
  type DemoStockRow
} from './glass-catalog-stock-demo.data';

@Component({
  selector: 'pp-glass-catalog-stock-demo',
  standalone: true,
  imports: [
    GlassHeaderComponent, GlassBreadcrumbsComponent, GlassDataSummaryComponent, GlassFiltersBarComponent,
    GlassInputComponent, GlassSelectComponent, GlassButtonComponent, GlassDataGridComponent,
    GlassPaginationComponent, GlassDrawerComponent, GlassPanelComponent, GlassBadgeComponent,
    GlassStatusIndicatorComponent, GlassDividerComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-3" data-testid="catalog-stock-proof-screen">
      <pp-glass-breadcrumbs [items]="breadcrumbs" />
      <pp-glass-header title="Stok Listesi — Sıfır Özel Stil Kanıt Ekranı" subtitle="Yalnızca Glasscn bileşenleri + token profilleri">
        <pp-glass-button variant="primary" size="sm" icon="plus" (pressed)="notifyQuickAdd()">Hızlı Stok Girişi</pp-glass-button>
      </pp-glass-header>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <pp-glass-data-summary label="Toplam Kalem" [value]="'' + filteredRows().length" delta="Anlık filtre" />
        <pp-glass-data-summary label="Kritik Stok" [value]="'' + criticalCount()" delta="Emniyet altı" />
        <pp-glass-data-summary label="Toplam Miktar" [value]="'' + totalQuantity()" delta="Tabular-nums" />
      </div>

      <pp-glass-filters ariaLabel="Stok filtreleri">
        <div class="flex-1 min-w-[180px]">
          <app-glass-input inputId="demo-stock-search" label="SKU veya Ürün Ara" type="search" placeholder="Örn: Vana, PP-304..." [value]="search()" (valueChange)="search.set($event)" />
        </div>
        <div class="w-44">
          <app-glass-select label="Kategori" [options]="categoryOptions" [value]="category()" (valueChange)="category.set($event)" />
        </div>
        <pp-glass-button size="sm" variant="ghost" (pressed)="resetFilters()">Sıfırla</pp-glass-button>
      </pp-glass-filters>

      <pp-glass-data-grid ariaLabel="Demo stok tablosu" [columns]="columns" [rows]="filteredRows()" [selectedId]="selectedRow()?.id ?? null" (rowSelected)="openDetail($event)" />
      <pp-glass-pagination [(page)]="page" [pageSize]="5" [totalItems]="filteredRows().length" />

      <pp-glass-drawer [open]="!!selectedRow()" [title]="selectedRow()?.name ?? 'Stok Detayı'" [subtitle]="selectedRow()?.sku ?? ''" mode="modal" (closed)="selectedRow.set(null)">
        @if (selectedRow(); as item) {
          <pp-glass-panel heading="Stok Özeti">
            <div class="flex items-center justify-between text-xs"><span>Kategori</span><pp-glass-badge tone="info">{{ item.category }}</pp-glass-badge></div>
            <pp-glass-divider />
            <div class="flex items-center justify-between text-xs lg-tabular-nums"><span>Fiili / Emniyet</span><strong>{{ item.qty }} / {{ item.minQty }} {{ item.unit }}</strong></div>
            <div class="flex items-center justify-between text-xs"><span>Lokasyon</span><span>{{ item.warehouse }}</span></div>
            <div class="flex items-center justify-between text-xs">
              <span>Durum</span>
              <pp-glass-status [label]="item.qty < item.minQty ? 'Kritik Seviye' : 'Yeterli'" [state]="item.qty < item.minQty ? 'warn' : 'ok'" />
            </div>
          </pp-glass-panel>
        }
        <div drawer-footer>
          <pp-glass-button size="sm" variant="ghost" (pressed)="selectedRow.set(null)">Kapat</pp-glass-button>
          <pp-glass-button size="sm" variant="primary" (pressed)="notifyQuickAdd()">Talep Oluştur</pp-glass-button>
        </div>
      </pp-glass-drawer>
    </div>
  `
})
export class GlassCatalogStockDemoComponent {
  private readonly toast = inject(GlassToastService);
  readonly search = signal('');
  readonly category = signal('all');
  readonly page = signal(1);
  readonly selectedRow = signal<DemoStockRow | null>(null);
  readonly breadcrumbs = DEMO_STOCK_BREADCRUMBS;
  readonly categoryOptions = DEMO_STOCK_CATEGORIES;
  readonly columns = DEMO_STOCK_COLUMNS;

  readonly filteredRows = computed(() => {
    const q = this.search().trim().toLocaleLowerCase('tr');
    const cat = this.category();
    return DEMO_STOCK_ROWS.filter(r =>
      (cat === 'all' || r.category === cat) &&
      (!q || r.name.toLocaleLowerCase('tr').includes(q) || r.sku.toLocaleLowerCase('tr').includes(q))
    );
  });

  readonly criticalCount = computed(() => this.filteredRows().filter(r => r.qty < r.minQty).length);
  readonly totalQuantity = computed(() => this.filteredRows().reduce((acc, r) => acc + r.qty, 0));

  openDetail(row: DemoStockRow): void { this.selectedRow.set(row); }
  resetFilters(): void { this.search.set(''); this.category.set('all'); }
  notifyQuickAdd(): void { this.toast.show('success', 'Stok Akışı', 'Stok akışı yalnızca Glasscn bileşenleriyle tetiklendi.'); }
}
