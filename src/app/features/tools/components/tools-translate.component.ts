import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ToolsService } from '../services/tools.service';

@Component({
  selector: 'app-tools-translate',
  imports: [MatIconModule],
  templateUrl: './tools-translate.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolsTranslateComponent {
  readonly tools = inject(ToolsService);
}
