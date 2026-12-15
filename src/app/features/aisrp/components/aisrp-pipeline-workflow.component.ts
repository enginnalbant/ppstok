import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpPlatformService, AisrpVisualOrchestratorService } from '../../../core/aisrp/aisrp.barrel';
import type { PipelineStageState } from '../../../core/aisrp/intelligence/ai-evidence-comparator.utils';
import type { StokKarti } from '../../../models';

@Component({
  selector: 'app-aisrp-pipeline-workflow',
  imports: [MatIconModule],
  templateUrl: './aisrp-pipeline-workflow.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AisrpPipelineWorkflowComponent {
  readonly orchestrator = inject(AisrpVisualOrchestratorService);
  readonly platform = inject(AisrpPlatformService);
  readonly activeTab = signal<'pipeline' | 'comparison' | 'telemetry' | 'architecture'>('pipeline');

  stageTone(state: PipelineStageState): string {
    switch (state) {
      case 'passed': return 'border-emerald-200 bg-emerald-50/70 text-emerald-900';
      case 'skipped': return 'border-sky-200/70 bg-sky-50/50 text-sky-800';
      case 'running': return 'border-indigo-300 bg-indigo-50 text-indigo-900 animate-pulse';
      case 'warning': return 'border-amber-200 bg-amber-50/80 text-amber-900';
      case 'blocked': return 'border-rose-300 bg-rose-50 text-rose-900';
      default: return 'border-slate-200 bg-white text-slate-500';
    }
  }

  stageLabel(state: PipelineStageState): string {
    switch (state) {
      case 'passed': return 'BAŞARILI';
      case 'skipped': return 'ATLANDI';
      case 'running': return 'ÇALIŞIYOR';
      case 'warning': return 'UYARI';
      case 'blocked': return 'ENGELLİ';
      default: return 'HAZIR';
    }
  }

  confirm(product: StokKarti): void {
    this.orchestrator.confirmVisualCandidate(product, true);
  }
}
