import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-talep-kpi-cards',
  imports: [CommonModule, MatIconModule],
  templateUrl: './talep-kpi-cards.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TalepKpiCardsComponent {
  readonly store = inject(AppStoreService);
  readonly reqs = inject(RequisitionsService);
}
