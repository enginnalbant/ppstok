import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import type { AiChatMessage } from '../../../models';
import { AiChartCardComponent } from './ai-chart-card.component';

@Component({
  selector: 'app-ai-message-card',
  standalone: true,
  imports: [FormsModule, MatIconModule, AiChartCardComponent],
  templateUrl: './ai-message-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiMessageCardComponent {
  readonly message = input.required<AiChatMessage>();
  readonly approveAction = output<{ messageId: string; decision: 'APPROVED' | 'REJECTED' }>();
  readonly submitFeedback = output<{ messageId: string; decision: 'ACCEPTED' | 'CORRECTED' | 'REJECTED'; reason?: string }>();

  readonly showSteps = signal<boolean>(false);
  readonly showReasonInput = signal<boolean>(false);
  readonly pendingDecision = signal<'CORRECTED' | 'REJECTED'>('CORRECTED');
  readonly feedbackReason = signal<string>('');

  formatTime(iso: string): string {
    try {
      return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  openReasonForm(decision: 'CORRECTED' | 'REJECTED'): void {
    this.pendingDecision.set(decision);
    this.showReasonInput.set(true);
  }

  sendReason(): void {
    this.submitFeedback.emit({
      messageId: this.message().id,
      decision: this.pendingDecision(),
      reason: this.feedbackReason()
    });
    this.feedbackReason.set('');
    this.showReasonInput.set(false);
  }
}
