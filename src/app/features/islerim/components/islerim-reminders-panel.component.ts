import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../services/planning-workspace.service';

@Component({
  selector: 'app-islerim-reminders-panel',
  imports: [MatIconModule],
  templateUrl: './islerim-reminders-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class IslerimRemindersPanelComponent {
  readonly planning = inject(PlanningWorkspaceService);
}
