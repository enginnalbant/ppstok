import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { PiClassificationResult } from '../../../models';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-queue',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './pi-queue.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiQueueComponent {
  readonly pi = inject(ProductIntelligenceService);

  readonly searchQuery = signal<string>('');
  readonly decisionFilter = signal<string>('ALL');
  readonly correctingId = signal<string | null>(null);
  readonly correctedCategory = signal<string>('');
  readonly correctionReason = signal<string>('');

  readonly filteredItems = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const f = this.decisionFilter();
    return this.pi.classifications().filter(item => {
      const matchQ = !q || item.productName.toLowerCase().includes(q) || item.productIdentity.toLowerCase().includes(q) || (item.proposedCategory || '').toLowerCase().includes(q);
      const matchF = f === 'ALL' || (f === 'CONFLICT' ? item.conflictDetected : item.decision === f);
      return matchQ && matchF;
    });
  });

  readonly eligibleCount = computed(
    () => this.pi.classifications().filter(c => c.approvalState === 'PENDING' && c.decision === 'AUTO_APPROVAL_ELIGIBLE' && !c.conflictDetected).length
  );

  startCorrection(item: PiClassificationResult): void {
    this.correctingId.set(item.productId);
    this.correctedCategory.set(item.proposedCategory ?? this.pi.governance.categories()[0]?.name ?? '');
    this.correctionReason.set('');
  }

  saveCorrection(item: PiClassificationResult): void {
    if (!this.correctedCategory().trim()) return;
    this.pi.submitFeedback(item, 'CORRECTED', this.correctedCategory(), this.correctionReason());
    this.correctingId.set(null);
  }
}
