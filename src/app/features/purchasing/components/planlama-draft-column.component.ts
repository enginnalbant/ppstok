import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { PlannedOrdersService } from '../services/planned-orders.service';
import { QuoteWizardService } from '../services/quote-wizard.service';

@Component({
  selector: 'app-planlama-draft-column',
  imports: [CommonModule, MatIconModule],
  templateUrl: './planlama-draft-column.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlanlamaDraftColumnComponent {
  readonly store = inject(AppStoreService);
  readonly planned = inject(PlannedOrdersService);
  readonly quoteWizard = inject(QuoteWizardService);

  readonly draftPlannedOrders = computed(() =>
    this.store.plannedOrders().filter(p => p.stage === 'Draft')
  );
}
