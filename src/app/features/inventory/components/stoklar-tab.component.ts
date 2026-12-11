import { ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { InventorySubView } from '../../../models';
import { InvReceiptDetailModalComponent } from '../modals/inv-receipt-detail-modal.component';
import { InventoryDashboardService } from '../services/inventory-dashboard.service';
import { InventoryEngineService } from '../services/inventory-engine.service';
import { InventoryService } from '../services/inventory.service';
import { StockMovementsService } from '../services/stock-movements.service';
import { InvMovementsViewComponent } from './workspace/inv-movements-view.component';
import { InvOverviewViewComponent } from './workspace/inv-overview-view.component';
import { InvProductInspectorComponent } from './workspace/inv-product-inspector.component';
import { InvProductsViewComponent } from './workspace/inv-products-view.component';
import { InvReceiptsViewComponent } from './workspace/inv-receipts-view.component';
import { InvSettingsViewComponent } from './workspace/inv-settings-view.component';
import { InvStockViewComponent } from './workspace/inv-stock-view.component';
import { InvWarehousesViewComponent } from './workspace/inv-warehouses-view.component';

@Component({
  selector: 'app-stoklar-tab',
  imports: [
    MatIconModule,
    InvOverviewViewComponent,
    InvProductsViewComponent,
    InvStockViewComponent,
    InvWarehousesViewComponent,
    InvMovementsViewComponent,
    InvReceiptsViewComponent,
    InvSettingsViewComponent,
    InvProductInspectorComponent,
    InvReceiptDetailModalComponent
  ],
  templateUrl: './stoklar-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StoklarTabComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  readonly engine = inject(InventoryEngineService);
  readonly movements = inject(StockMovementsService);
  readonly host = input<any>();

  @ViewChild('unifiedSearchInput') searchInput?: ElementRef<HTMLInputElement>;

  readonly subViews: { id: InventorySubView; label: string; icon: string }[] = [
    { id: 'overview', label: 'Genel Bakış', icon: 'home' },
    { id: 'products', label: 'Ürünler & Hareketler', icon: 'inventory_2' },
    { id: 'movements', label: 'Hareketler & Defter', icon: 'swap_horiz' },
    { id: 'receipts', label: 'Fişler', icon: 'receipt_long' },
    { id: 'stock', label: 'Hızlı İşlem & Barkod', icon: 'qr_code_scanner' },
    { id: 'warehouses', label: 'Depolar', icon: 'warehouse' },
    { id: 'settings', label: 'Ayarlar', icon: 'tune' }
  ];

  @HostListener('window:keydown', ['$event'])
  onShortcutKey(ev: KeyboardEvent): void {
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      this.searchInput?.nativeElement.focus();
      this.searchInput?.nativeElement.select();
    }
  }

  onUnifiedSearch(value: string): void {
    this.dash.unifiedSearchQuery.set(value);
    this.inv.stockSearchQuery.set(value);
    this.movements.stockMovementSearchQuery.set(value);
  }
}
