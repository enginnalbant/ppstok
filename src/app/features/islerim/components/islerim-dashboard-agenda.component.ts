import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../services/planning-workspace.service';

@Component({
  selector: 'app-islerim-dashboard-agenda',
  imports: [MatIconModule],
  templateUrl: './islerim-dashboard-agenda.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class IslerimDashboardAgendaComponent {
  readonly planning = inject(PlanningWorkspaceService);
}
