import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { PiKnowledgeEdge, PiRelationType } from '../../../models';
import { ProductIntelligenceService } from '../../../core/product-intelligence/product-intelligence.service';

@Component({
  selector: 'app-pi-graph',
  standalone: true,
  imports: [],
  templateUrl: './pi-graph.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PiGraphComponent {
  readonly pi = inject(ProductIntelligenceService);

  readonly relationFilter = signal<string>('ALL');
  readonly nodeSearch = signal<string>('');
  readonly selectedEdge = signal<PiKnowledgeEdge | null>(null);

  readonly relationTypes: PiRelationType[] = [
    'IS_A', 'BELONGS_TO', 'HAS_ATTRIBUTE', 'HAS_STANDARD', 'MADE_OF',
    'HAS_VARIANT', 'RELATED_TO', 'SYNONYM_OF', 'PARENT_OF',
    'COMPATIBLE_WITH', 'REPLACES', 'DERIVED_FROM'
  ];

  readonly filteredEdges = computed(() => {
    const rel = this.relationFilter();
    const q = this.nodeSearch().trim().toLowerCase();
    return this.pi.knowledgeEdges().filter(e => {
      const matchRel = rel === 'ALL' || e.relation === rel;
      const matchQ = !q || e.sourceId.toLowerCase().includes(q) || e.targetId.toLowerCase().includes(q);
      return matchRel && matchQ;
    });
  });
}
