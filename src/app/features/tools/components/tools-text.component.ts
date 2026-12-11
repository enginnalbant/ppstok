import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ToolsService } from '../services/tools.service';

@Component({
  selector: 'app-tools-text',
  imports: [MatIconModule],
  templateUrl: './tools-text.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolsTextComponent {
  readonly tools = inject(ToolsService);
}
