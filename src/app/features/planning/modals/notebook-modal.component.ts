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
  readonly colors = ['#3b82f6', 'var(--pp-emerald-500)', 'var(--pp-amber-500)', 'var(--pp-coral-500)', 'var(--pp-violet-500)', '#ec4899', 'var(--pp-teal-500)', '#64748b'];
}
