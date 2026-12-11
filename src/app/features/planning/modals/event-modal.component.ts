import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../../islerim/services/planning-workspace.service';

@Component({
  selector: 'app-event-modal',
  imports: [MatIconModule],
  templateUrl: './event-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventModalComponent {
  readonly planning = inject(PlanningWorkspaceService);
}
