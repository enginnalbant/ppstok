import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { PlannedOrdersService } from '../services/planned-orders.service';

@Component({
  selector: 'app-planning-wizard-modal',
  imports: [CommonModule, ReactiveFormsModule, MatIconModule],
  templateUrl: './planning-wizard-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlanningWizardModalComponent {
  readonly planned = inject(PlannedOrdersService);
}
