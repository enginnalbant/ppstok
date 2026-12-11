import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { SiparisKalem } from '../../../models';
import type { CariStatement } from '../logic/cari-statements.utils';

@Component({
  selector: 'app-mutabakat-operational-panel',
  imports: [],
  templateUrl: './mutabakat-operational-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MutabakatOperationalPanelComponent {
  readonly statement = input.required<CariStatement>();

  getDeliveredQty(item: SiparisKalem): number {
    return (item.deliveries || []).reduce((sum, d) => sum + d.quantity, 0);
  }
}
