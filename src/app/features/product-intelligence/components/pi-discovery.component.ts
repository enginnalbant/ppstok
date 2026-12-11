import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import type { PiDiscoveredFamily } from '../../../models';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-discovery',
  standalone: true,
  imports: [],
  templateUrl: './pi-discovery.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiDiscoveryComponent {
  readonly pi = inject(ProductIntelligenceService);

  proposeFromFamily(fam: PiDiscoveredFamily): void {
    const name = fam.subtype || `${fam.productIdentity} Group`;
    this.pi.governance.proposeCategory(
      name,
      fam.familyName,
      [fam.productIdentity],
      `Ürün Ailesi Keşfi kümesinden (${fam.memberIds.length} ürün) oluşturulan kontrollü öneri.`
    );
  }
}
