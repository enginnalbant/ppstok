import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../services/planning-workspace.service';

@Component({
  selector: 'app-islerim-dashboard-todos',
  imports: [MatIconModule],
  templateUrl: './islerim-dashboard-todos.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class IslerimDashboardTodosComponent {
  readonly planning = inject(PlanningWorkspaceService);
}
