import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';
import { ToolsService } from '../services/tools.service';
import { ToolsBookmarksComponent } from './tools-bookmarks.component';
import { ToolsDashboardComponent } from './tools-dashboard.component';
import { ToolsTextComponent } from './tools-text.component';
import { ToolsTranslateComponent } from './tools-translate.component';

@Component({
  selector: 'app-tools-tab',
  imports: [
    MatIconModule,
    ToolsDashboardComponent,
    ToolsTextComponent,
    ToolsTranslateComponent,
    ToolsBookmarksComponent
  ],
  templateUrl: './tools-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolsTabComponent {
  readonly ui = inject(AppUiService);
  readonly tools = inject(ToolsService);
}
