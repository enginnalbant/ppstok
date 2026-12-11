import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../services/planning-workspace.service';

@Component({
  selector: 'app-islerim-notebooks-notes',
  imports: [MatIconModule],
  templateUrl: './islerim-notebooks-notes.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class IslerimNotebooksNotesComponent {
  readonly planning = inject(PlanningWorkspaceService);
}
