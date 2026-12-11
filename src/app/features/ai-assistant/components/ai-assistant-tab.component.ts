import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { QUICK_OPERATIONAL_PROMPTS } from '../engines/ai-intent-router.utils';
import { AiAssistantService } from '../services/ai-assistant.service';
import { AiAnalyticsPanelComponent } from './ai-analytics-panel.component';
import { AiGatewayPanelComponent } from './ai-gateway-panel.component';
import { AiGraphPanelComponent } from './ai-graph-panel.component';
import { AiLearningEvalPanelComponent } from './ai-learning-eval-panel.component';
import { AiMessageCardComponent } from './ai-message-card.component';
import { AiOutboxPanelComponent } from './ai-outbox-panel.component';
import { AiRagPanelComponent } from './ai-rag-panel.component';
import { AiRuntimePanelComponent } from './ai-runtime-panel.component';

export type AiWorkspaceMode = 'chat' | 'graph' | 'outbox' | 'gateway' | 'rag' | 'analytics' | 'learning';

@Component({
  selector: 'app-ai-assistant-tab',
  standalone: true,
  imports: [
    FormsModule,
    MatIconModule,
    AiMessageCardComponent,
    AiRuntimePanelComponent,
    AiGraphPanelComponent,
    AiOutboxPanelComponent,
    AiGatewayPanelComponent,
    AiRagPanelComponent,
    AiAnalyticsPanelComponent,
    AiLearningEvalPanelComponent
  ],
  templateUrl: './ai-assistant-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiAssistantTabComponent {
  readonly ai = inject(AiAssistantService);
  readonly quickPrompts = QUICK_OPERATIONAL_PROMPTS;
  readonly workspaceModes: readonly { id: AiWorkspaceMode; label: string; icon: string }[] = [
    { id: 'chat', label: 'Sohbet Asistanı', icon: 'forum' },
    { id: 'graph', label: 'Bilgi Grafı (LadybugDB)', icon: 'hub' },
    { id: 'outbox', label: 'Outbox & Worker', icon: 'sync_alt' },
    { id: 'gateway', label: 'Action Gateway & Onay', icon: 'verified_user' },
    { id: 'rag', label: 'RAG & Belgeler', icon: 'description' },
    { id: 'analytics', label: 'Analitik & Raporlar', icon: 'assessment' },
    { id: 'learning', label: 'Öğrenme & Değerlendirme', icon: 'psychology' }
  ];

  readonly workspaceMode = signal<AiWorkspaceMode>('chat');
  readonly draftPrompt = signal<string>('');
  readonly sessionSearch = signal<string>('');

  readonly filteredSessions = computed(() => {
    const q = this.sessionSearch().trim().toLocaleLowerCase('tr-TR');
    const all = this.ai.sessions();
    return q ? all.filter(s => s.title.toLocaleLowerCase('tr-TR').includes(q)) : all;
  });

  async submitPrompt(overrideText?: string): Promise<void> {
    const text = (overrideText ?? this.draftPrompt()).trim();
    if (!text) return;
    if (!overrideText) this.draftPrompt.set('');
    await this.ai.sendMessage(text);
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void this.submitPrompt();
    }
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (!files) return;
    for (let i = 0; i < files.length; i++) {
      void this.ai.addAttachment(files[i]);
    }
    input.value = '';
  }
}
