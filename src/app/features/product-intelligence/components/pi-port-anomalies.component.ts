import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';
import type { PiAuditFlagType } from '../../../models';

@Component({
  selector: 'app-pi-port-anomalies',
  standalone: true,
  imports: [],
  templateUrl: './pi-port-anomalies.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiPortAnomaliesComponent {
  readonly pi = inject(ProductIntelligenceService);

  readonly flagFilter = signal<'ALL' | PiAuditFlagType>('ALL');
  readonly search = signal<string>('');

  readonly counts = computed(() => {
    const flags = this.pi.portCatalog.auditFlags();
    return {
      all: flags.length,
      uncertain: flags.filter(f => f.flagType === 'EMIN_OLUNAMAYAN_ATAMA').length,
      duplicate: flags.filter(f => f.flagType === 'MUKERRER_KALEM').length,
      nonStandard: flags.filter(f => f.flagType === 'STANDART_DISI_KOD').length,
      negative: flags.filter(f => f.flagType === 'NEGATIF_STOK').length
    };
  });

  readonly filteredFlags = computed(() => {
    const type = this.flagFilter();
    const q = this.search().trim().toLowerCase();
    return this.pi.portCatalog.auditFlags().filter(f => {
      const mType = type === 'ALL' || f.flagType === type;
      const mQuery =
        !q ||
        f.stockCode.toLowerCase().includes(q) ||
        f.productName.toLowerCase().includes(q) ||
        f.assignedPath.toLowerCase().includes(q) ||
        f.note.toLowerCase().includes(q);
      return mType && mQuery;
    });
  });

  async runCatalogAudit(): Promise<void> {
    const fallback = this.pi.catalogInputs().map(c => ({
      id: c.productId,
      stockCode: c.sku ?? '',
      productName: c.productName,
      anaDepoQty: c.stockQty ?? 0
    }));
    const count = await this.pi.portCatalog.loadDefaultPortCatalog(fallback);
    if (count > 0) {
      this.pi.governance.notify(`${count} kalem denetlendi: ${this.pi.portCatalog.auditFlags().length} katalog bulgusu.`);
    }
  }
}
