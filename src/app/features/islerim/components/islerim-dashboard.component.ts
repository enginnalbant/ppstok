import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../services/planning-workspace.service';
import { ShipmentsService } from '../services/shipments.service';
import { TemplatesService } from '../services/templates.service';
import { IslerimDashboardAgendaComponent } from './islerim-dashboard-agenda.component';
import { IslerimDashboardTodosComponent } from './islerim-dashboard-todos.component';

@Component({
  selector: 'app-islerim-dashboard',
  imports: [MatIconModule, IslerimDashboardAgendaComponent, IslerimDashboardTodosComponent],
  templateUrl: './islerim-dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimDashboardComponent {
  readonly planning = inject(PlanningWorkspaceService);
  readonly shipments = inject(ShipmentsService);
  readonly templates = inject(TemplatesService);
}
