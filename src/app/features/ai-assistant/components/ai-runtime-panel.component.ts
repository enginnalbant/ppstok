import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AI_PROVIDER_PRESETS } from '../../../models';
import { AiAssistantService } from '../services/ai-assistant.service';

@Component({
  selector: 'app-ai-runtime-panel',
  standalone: true,
  imports: [FormsModule, MatIconModule],
  templateUrl: './ai-runtime-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiRuntimePanelComponent {
  readonly ai = inject(AiAssistantService);
  readonly presets = AI_PROVIDER_PRESETS;
  readonly modelQuickPicks = [
    'qwen3.5:4b',
    'qwen3.5:9b',
    'qwen2.5:7b-instruct',
    'gemma3:4b',
    'llama3.1:8b'
  ];
}
