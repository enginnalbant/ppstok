import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { BookmarkModalComponent } from '../modals/bookmark-modal.component';
import { ToolsService } from '../services/tools.service';

@Component({
  selector: 'app-tools-bookmarks',
  imports: [MatIconModule, BookmarkModalComponent],
  templateUrl: './tools-bookmarks.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolsBookmarksComponent {
  readonly tools = inject(ToolsService);
}
