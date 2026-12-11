import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { StockLocation } from '../../../../models';
import { InventoryCatalogService } from '../../services/inventory-catalog.service';
import { InventoryEngineService } from '../../services/inventory-engine.service';

@Component({
  selector: 'app-inv-warehouse-forms',
  imports: [FormsModule, MatIconModule],
  templateUrl: './inv-warehouse-forms.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvWarehouseFormsComponent {
  readonly engine = inject(InventoryEngineService);
  readonly catalog = inject(InventoryCatalogService);

  readonly whCode = signal<string>('');
  readonly whName = signal<string>('');
  readonly whCapacity = signal<number>(2000);
  readonly whAddress = signal<string>('');

  readonly locWarehouseId = signal<string>('wh_merkez');
  readonly locParentId = signal<string>('');
  readonly locCode = signal<string>('');
  readonly locName = signal<string>('');
  readonly locType = signal<StockLocation['locationType']>('rack');
  readonly locCapacity = signal<number>(500);

  async addWarehouse(): Promise<void> {
    if (!this.whCode().trim() || !this.whName().trim()) return;
    await this.catalog.saveWarehouse({
      code: this.whCode().trim().toUpperCase(),
      name: this.whName().trim(),
      totalCapacity: Math.max(0, Number(this.whCapacity() || 0)),
      address: this.whAddress().trim(),
      active: true
    });
    this.whCode.set('');
    this.whName.set('');
    this.whAddress.set('');
  }

  async addLocation(): Promise<void> {
    if (!this.locCode().trim() || !this.locName().trim()) return;
    await this.catalog.saveLocation({
      warehouseId: this.locWarehouseId(),
      parentId: this.locParentId() || null,
      code: this.locCode(),
      name: this.locName(),
      locationType: this.locType(),
      capacity: this.locCapacity()
    });
    this.locCode.set('');
    this.locName.set('');
  }
}
