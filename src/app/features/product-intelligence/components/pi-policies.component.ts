import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { PiEvaluationReport, PiPolicyConfig } from '../../../models';
import { runPiEvaluationBenchmark } from '../../../core/domain/product-intelligence';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-policies',
  standalone: true,
  imports: [],
  templateUrl: './pi-policies.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiPoliciesComponent {
  readonly pi = inject(ProductIntelligenceService);

  readonly draft = signal<PiPolicyConfig>({ ...this.pi.governance.policy() });
  readonly regressionCheck = signal<PiEvaluationReport | null>(null);

  updateField<K extends keyof PiPolicyConfig>(key: K, val: PiPolicyConfig[K]): void {
    this.draft.update(cur => ({ ...cur, [key]: val }));
    this.regressionCheck.set(null);
  }

  testPolicyBeforeDeploy(): void {
    const rep = runPiEvaluationBenchmark(this.draft(), this.pi.terminology(), this.pi.governance.categories());
    this.regressionCheck.set(rep);
  }

  deployPolicy(): void {
    const rep = this.regressionCheck();
    if (!rep || rep.scenarios.some(s => !s.passed)) {
      this.pi.governance.notify('Politika değişikliği önce Senaryo A–G regresyon testinden geçmelidir.');
      return;
    }
    const nextVer = `pi-rules-v1.0.${this.pi.governance.auditEvents().length}`;
    const finalPolicy: PiPolicyConfig = { ...this.draft(), ruleVersion: nextVer };
    this.draft.set(finalPolicy);
    this.pi.governance.updatePolicy(finalPolicy);
    this.pi.runEvaluation();
  }
}
