import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IslerimNotebooksNotesComponent } from './islerim-notebooks-notes.component';
import { IslerimRemindersPanelComponent } from './islerim-reminders-panel.component';

@Component({
  selector: 'app-islerim-planlama',
  imports: [IslerimNotebooksNotesComponent, IslerimRemindersPanelComponent],
  templateUrl: './islerim-planlama.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimPlanlamaComponent {}
