import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { computeSupplierProfiles } from '../../engines/supplier-engine.utils';
import { InventoryCatalogService } from '../../services/inventory-catalog.service';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';

@Component({
  selector: 'app-inv-suppliers-view',
  imports: [DecimalPipe, FormsModule],
  templateUrl: './inv-suppliers-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvSuppliersViewComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly catalog = inject(InventoryCatalogService);
  readonly supplierProfiles = computed(() =>
    computeSupplierProfiles(this.dash.store.cariler(), this.dash.store.siparisler(), this.dash.store.invDb.supplierParts())
  );

  readonly cariId = signal<string>('');
  readonly partId = signal<string>('');
  readonly supplierSku = signal<string>('');
  readonly manufacturer = signal<string>('');
  readonly unitPrice = signal<number>(0);
  readonly currency = signal<'₺' | '$' | '€'>('₺');
  readonly leadTimeDays = signal<number>(7);

  async addSupplierPart(): Promise<void> {
    const cari = this.dash.store.cariler().find(c => c.id === this.cariId());
    const part = this.dash.store.stokKartlari().find(p => p.id === this.partId());
    if (!cari || !part || !this.supplierSku().trim() || this.unitPrice() <= 0) return;

    await this.catalog.saveSupplierPart({
      cariId: cari.id,
      cariName: cari.name,
      partId: part.id,
      productCode: part.productCode,
      productName: part.productName,
      supplierSku: this.supplierSku().trim().toUpperCase(),
      manufacturer: this.manufacturer().trim(),
      unitPrice: Number(this.unitPrice()),
      currency: this.currency(),
      leadTimeDays: Math.max(0, Number(this.leadTimeDays() || 0))
    });
    this.supplierSku.set('');
    this.unitPrice.set(0);
  }
}
