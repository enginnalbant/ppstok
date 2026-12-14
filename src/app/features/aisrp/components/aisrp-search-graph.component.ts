import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpCameraService, AisrpPlatformService } from '../../../core/aisrp/aisrp.barrel';
import { AppStoreService } from '../../../core/state/app-store.service';
import type { AisrpGraphEdge, ResolutionCandidate } from '../../../models';

export interface GraphEdgeRow {
  id: string;
  relationType: AisrpGraphEdge['relationType'];
  targetLabel: string;
  targetType: string;
  source: string;
  confidence: number;
  verificationStatus: AisrpGraphEdge['verificationStatus'];
}

@Component({
  selector: 'app-aisrp-search-graph',
  imports: [MatIconModule],
  templateUrl: './aisrp-search-graph.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AisrpSearchGraphComponent {
  readonly platform = inject(AisrpPlatformService);
  readonly camera = inject(AisrpCameraService);
  private readonly store = inject(AppStoreService);

  readonly initialProductId = input<string | null>(null);
  readonly selectedProductId = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly hintChips = [
    'M8x30',
    'bombe başlı vida',
    '6204 2RS',
    'galvanizli civata',
    'BMB BŞL VİDA M8X30 ZN'
  ] as const;

  readonly catalogProducts = computed(() => this.store.stokKartlari().slice(0, 60));

  readonly activeProductId = computed<string>(() =>
    this.selectedProductId()
    ?? this.initialProductId()
    ?? this.platform.lastResolution()?.matchedProductId
    ?? this.store.stokKartlari()[0]?.id
    ?? ''
  );

  readonly graphView = computed(() => {
    const pid = this.activeProductId();
    if (!pid) return null;
    const ctx = this.platform.getProductGraphContext(pid);
    const nodeMap = new Map(ctx.traversal.visitedNodes.map(n => [n.id, n]));
    const rows: GraphEdgeRow[] = ctx.traversal.traversedEdges.slice(0, 32).map(e => {
      const target = nodeMap.get(e.toNodeId);
      return {
        id: e.id,
        relationType: e.relationType,
        targetLabel: target?.label ?? e.toNodeId,
        targetType: target?.nodeType ?? 'Node',
        source: e.source,
        confidence: e.confidence,
        verificationStatus: e.verificationStatus
      };
    });
    return { nodeCount: ctx.traversal.visitedNodes.length, edgeCount: ctx.traversal.traversedEdges.length, rows };
  });

  readonly metricCards = computed(() => {
    const t = this.platform.telemetry();
    const camInit = this.camera.lastInitDurationMs() || t.cameraInitMs;
    return [
      { label: 'Kamera Başlatma', value: `${camInit} ms` },
      { label: 'Ort. Çözümleme', value: `${t.avgDecodeMs} ms` },
      { label: 'Tam İndeks', value: `${t.avgExactLookupMs} ms` },
      { label: 'AI Yeniden Sıralama', value: `${t.avgAiResolveMs} ms` },
      { label: 'Engellenen Tekrar', value: `${t.duplicateSuppressed}` },
      { label: 'Reddedilen Eski Olay', value: `${t.staleEventsRejected}` }
    ];
  });

  runSearch(query: string): void {
    this.platform.runSemanticSearch(query);
  }

  addCandidateToSession(cand: ResolutionCandidate): void {
    this.platform.processInput('manual', cand.productCode);
    this.notice.set(`${cand.productCode} oturuma eklendi.`);
  }

  inspectGraph(productId: string): void {
    this.selectedProductId.set(productId);
  }

  approveFeedback(feedbackId: string): void {
    const promoted = this.platform.approveFeedback(feedbackId);
    this.notice.set(promoted ? `Alias doğrulandı ve indekse eklendi: ${promoted.rawValue}` : 'Geri bildirim onaylandı.');
  }

  rollbackModel(modelId: string): void {
    const rolled = this.platform.rollbackModel(modelId);
    this.notice.set(rolled ? `${rolled.name} sürüm ${rolled.version} üzerine geri alındı.` : 'Geri alınabilir sürüm yok.');
  }
}
