import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { PlannedOrdersService } from '../services/planned-orders.service';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-planned-modal-wizard',
  imports: [MatIconModule],
  templateUrl: './planned-modal-wizard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlannedModalWizardComponent {
  readonly store = inject(AppStoreService);
  readonly planned = inject(PlannedOrdersService);
  readonly reqs = inject(RequisitionsService);

  readonly openRequisitions = computed(() =>
    this.store.requisitions().filter(r => r.status !== 'Sipariş Geçildi')
  );
  readonly selectedRequisitions = computed(() => {
    const ids = this.reqs.selectedRequisitionIds();
    return this.store.requisitions().filter(r => ids.includes(r.id));
  });
}
