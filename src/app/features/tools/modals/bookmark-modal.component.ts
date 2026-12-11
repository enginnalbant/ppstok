import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ToolsService } from '../services/tools.service';

@Component({
  selector: 'app-bookmark-modal',
  imports: [MatIconModule],
  templateUrl: './bookmark-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BookmarkModalComponent {
  readonly tools = inject(ToolsService);
}
