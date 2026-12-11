import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { StockLocation } from '../../../../models';
import { filterWarehouseTreeNodes, getLocationTypeLabel } from '../../engines/inventory-ops-view.utils';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InvWarehouseFormsComponent } from './inv-warehouse-forms.component';
import { InvWarehousesTopComponent } from './inv-warehouses-top.component';

@Component({
  selector: 'app-inv-warehouses-view',
  imports: [DecimalPipe, FormsModule, MatIconModule, InvWarehousesTopComponent, InvWarehouseFormsComponent],
  templateUrl: './inv-warehouses-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvWarehousesViewComponent {
  readonly dash = inject(InventoryDashboardService);

  readonly locationSearch = signal<string>('');
  readonly locationTypeFilter = signal<string>('all');

  readonly filteredTree = computed(() => {
    const q = this.locationSearch().trim() || this.dash.unifiedSearchQuery().trim();
    const tf = this.locationTypeFilter();
    return this.dash.selectedWarehouseTree()
      .map(group => ({
        warehouse: group.warehouse,
        nodes: filterWarehouseTreeNodes(group.nodes, q, tf)
      }))
      .filter(group => group.nodes.length > 0 || (!q && tf === 'all'));
  });

  readonly visibleLocationCount = computed(() =>
    this.filteredTree().reduce((sum, g) => sum + g.nodes.length, 0)
  );

  typeLabel(type: StockLocation['locationType']): string {
    return getLocationTypeLabel(type);
  }

  toggleWarehouse(id: string): void {
    this.dash.selectedWarehouseId.set(this.dash.selectedWarehouseId() === id ? 'all' : id);
  }
}
