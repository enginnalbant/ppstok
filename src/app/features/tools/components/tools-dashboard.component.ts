import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ToolsService } from '../services/tools.service';

@Component({
  selector: 'app-tools-dashboard',
  imports: [MatIconModule],
  templateUrl: './tools-dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolsDashboardComponent {
  readonly tools = inject(ToolsService);
}
