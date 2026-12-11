import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../../islerim/services/planning-workspace.service';

@Component({
  selector: 'app-notebook-modal',
  imports: [MatIconModule],
  templateUrl: './notebook-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NotebookModalComponent {
  readonly planning = inject(PlanningWorkspaceService);
  readonly colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#64748b'];
}
