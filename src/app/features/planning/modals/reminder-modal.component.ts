import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../../islerim/services/planning-workspace.service';

@Component({
  selector: 'app-reminder-modal',
  imports: [MatIconModule],
  templateUrl: './reminder-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReminderModalComponent {
  readonly planning = inject(PlanningWorkspaceService);
}
