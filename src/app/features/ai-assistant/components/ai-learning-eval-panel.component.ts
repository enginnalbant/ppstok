import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { AiLearnedRuleRecord } from '../../../models';
import { AiAnalyticsLearningService } from '../services/ai-analytics-learning.service';

@Component({
  selector: 'app-ai-learning-eval-panel',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './ai-learning-eval-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiLearningEvalPanelComponent {
  readonly svc = inject(AiAnalyticsLearningService);
  readonly newRuleText = signal<string>('');
  readonly newRuleDomain = signal<AiLearnedRuleRecord['domain']>('PROCUREMENT');

  addRule(): void {
    const txt = this.newRuleText().trim();
    if (!txt) return;
    this.svc.addRuleOrPreference(txt, this.newRuleDomain());
    this.newRuleText.set('');
  }

  ruleTone(status: string): string {
    if (status === 'APPROVED') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (status === 'REVOKED') return 'bg-red-50 text-red-700 border-red-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}
