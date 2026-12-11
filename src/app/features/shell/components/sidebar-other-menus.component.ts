import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { PlanningWorkspaceService } from '../../islerim/islerim.barrel';
import { ToolsService } from '../../tools/tools.barrel';

@Component({
  selector: 'app-sidebar-other-menus',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './sidebar-other-menus.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class SidebarOtherMenusComponent {
  readonly ui = inject(AppUiService);
  readonly store = inject(AppStoreService);
  readonly planning = inject(PlanningWorkspaceService);
  readonly tools = inject(ToolsService);

  readonly activeRemindersCount = computed(() =>
    this.store.reminders().filter(r => r.status === 'Active').length
  );
}
