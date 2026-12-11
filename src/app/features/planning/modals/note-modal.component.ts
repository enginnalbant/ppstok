import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../../islerim/services/planning-workspace.service';

@Component({
  selector: 'app-note-modal',
  imports: [MatIconModule],
  templateUrl: './note-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NoteModalComponent {
  readonly planning = inject(PlanningWorkspaceService);
}
