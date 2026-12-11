import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';
import { PiPortAnomaliesComponent } from './pi-port-anomalies.component';

@Component({
  selector: 'app-pi-audit',
  standalone: true,
  imports: [PiPortAnomaliesComponent],
  templateUrl: './pi-audit.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiAuditComponent {
  readonly pi = inject(ProductIntelligenceService);
  readonly query = signal<string>('');
  readonly actionFilter = signal<string>('ALL');

  readonly filteredEvents = computed(() => {
    const q = this.query().trim().toLowerCase();
    const act = this.actionFilter();
    return this.pi.governance.auditEvents().filter(e => {
      const mQ = !q || e.detail.toLowerCase().includes(q) || e.targetId.toLowerCase().includes(q) || e.action.toLowerCase().includes(q);
      const mA = act === 'ALL' || e.action === act;
      return mQ && mA;
    });
  });
}
