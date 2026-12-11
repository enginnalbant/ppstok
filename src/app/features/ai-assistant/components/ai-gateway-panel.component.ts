import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AI_TOOL_POLICY_CATALOG } from '../engines/action-gateway.engine';
import { AiGatewayRagService } from '../services/ai-gateway-rag.service';

@Component({
  selector: 'app-ai-gateway-panel',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './ai-gateway-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiGatewayPanelComponent {
  readonly svc = inject(AiGatewayRagService);
  readonly catalog = AI_TOOL_POLICY_CATALOG;

  readonly selectedTool = signal<string>('approve_purchase_order');
  readonly productCode = signal<string>('PP001298');
  readonly quantity = signal<number>(250);
  readonly amountTry = signal<number>(125000);
  readonly noteText = signal<string>('Emniyet stoku altı acil tedarik onayı');

  runPolicyEvaluation(): void {
    const tool = this.catalog.find(t => t.name === this.selectedTool());
    this.svc.authorizeAction(
      this.selectedTool(),
      `${this.productCode()} — ${tool?.description ?? this.selectedTool()}`,
      this.noteText(),
      {
        productCode: this.productCode().trim(),
        quantity: Number(this.quantity()),
        amount: Number(this.amountTry()),
        note: this.noteText().trim()
      }
    );
  }

  runLimitViolationProbe(): void {
    this.svc.authorizeAction(
      'approve_purchase_order',
      'Limit Aşımı Politika Testi',
      'Maksimum işlem tutarı (2.5M TRY) engelleme kontrolü',
      { productCode: 'PP001298', quantity: 500, amount: 9500000 }
    );
  }

  runSqlGuardProbe(): void {
    this.svc.authorizeAction(
      'get_stock',
      'SQL Enjeksiyon Koruma Testi',
      'Doğrudan SQL reddi kontrolü (Guide §14.1)',
      { filter: 'DROP TABLE ai_audit_logs;' }
    );
  }

  tierTone(tier: string): string {
    if (tier === 'APPROVAL_REQUIRED') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (tier === 'DRAFT') return 'bg-sky-50 text-sky-800 border-sky-200';
    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }

  auditTone(status: string): string {
    if (status === 'DENIED' || status === 'REJECTED') return 'bg-red-50 text-red-700 border-red-200';
    if (status === 'PENDING') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
}
