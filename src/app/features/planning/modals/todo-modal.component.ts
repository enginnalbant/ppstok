import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../../islerim/services/planning-workspace.service';

@Component({
  selector: 'app-todo-modal',
  imports: [MatIconModule],
  templateUrl: './todo-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TodoModalComponent {
  readonly planning = inject(PlanningWorkspaceService);
}
