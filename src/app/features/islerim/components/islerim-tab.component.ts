import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PlanningWorkspaceService } from '../services/planning-workspace.service';
import { IslerimDashboardComponent } from './islerim-dashboard.component';
import { IslerimPlanlamaComponent } from './islerim-planlama.component';
import { IslerimSablonlarComponent } from './islerim-sablonlar.component';
import { IslerimSevkiyatlarComponent } from './islerim-sevkiyatlar.component';

@Component({
  selector: 'app-islerim-tab',
  imports: [
    MatIconModule,
    IslerimDashboardComponent,
    IslerimPlanlamaComponent,
    IslerimSablonlarComponent,
    IslerimSevkiyatlarComponent
  ],
  templateUrl: './islerim-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IslerimTabComponent {
  readonly planning = inject(PlanningWorkspaceService);
}
