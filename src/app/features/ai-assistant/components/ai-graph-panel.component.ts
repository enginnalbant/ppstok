import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { GraphNodeLabel, PositionedGraphNode } from '../../../models';
import { AiGraphOutboxService } from '../services/ai-graph-outbox.service';

const FILTER_LABELS: readonly { id: GraphNodeLabel | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'Tümü' },
  { id: 'Product', label: 'Ürün' },
  { id: 'Supplier', label: 'Tedarikçi' },
  { id: 'PurchaseOrder', label: 'Sipariş' },
  { id: 'Subcontractor', label: 'Fasoncu' },
  { id: 'SubcontractOrder', label: 'Fason İş' },
  { id: 'PurchaseRequest', label: 'Talep' },
  { id: 'Warehouse', label: 'Depo' }
];

@Component({
  selector: 'app-ai-graph-panel',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './ai-graph-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiGraphPanelComponent {
  readonly svc = inject(AiGraphOutboxService);
  readonly filterOptions = FILTER_LABELS;

  readonly nodeLookup = computed(() => {
    const map = new Map<string, PositionedGraphNode>();
    for (const n of this.svc.positionedNodes()) map.set(n.id, n);
    return map;
  });

  readonly edgePaths = computed(() => {
    const map = this.nodeLookup();
    const active = this.svc.activeNodeId();
    return this.svc.visibleEdges()
      .map(edge => {
        const src = map.get(edge.source);
        const dst = map.get(edge.target);
        if (!src || !dst) return null;
        const midX = Math.round((src.x + dst.x) / 2);
        const midY = Math.round((src.y + dst.y) / 2) - 10;
        const d = `M ${src.x} ${src.y} Q ${midX} ${midY} ${dst.x} ${dst.y}`;
        const highlighted = active === edge.source || active === edge.target;
        return { ...edge, d, midX, midY, highlighted };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  });

  nodeStroke(node: PositionedGraphNode): string {
    if (this.svc.activeNodeId() === node.id) return '#18181b';
    if (node.riskTone === 'danger') return '#dc2626';
    if (node.riskTone === 'warning') return '#d97706';
    return '#cbd5e1';
  }

  nodeFill(node: PositionedGraphNode): string {
    if (this.svc.activeNodeId() === node.id) return '#18181b';
    if (node.riskTone === 'danger') return '#fef2f2';
    if (node.riskTone === 'warning') return '#fffbeb';
    return '#ffffff';
  }

  nodeTextColor(node: PositionedGraphNode): string {
    return this.svc.activeNodeId() === node.id ? '#ffffff' : '#18181b';
  }

  shortName(name: string): string {
    return name.length > 20 ? `${name.slice(0, 19)}…` : name;
  }
}
